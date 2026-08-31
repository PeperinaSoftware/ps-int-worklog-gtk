/*
 * WorklogEditDialog.qml - in-popup modal to create / edit / delete a worklog.
 *
 * Two flows:
 *   - openCreate(dayMs, startMs, endMs): user drag-selected; the dialog
 *     opens with the time pre-filled and the issue picker showing the
 *     configurable JQL (worklogIssueJql) results.
 *   - openEdit(entry): user clicked an existing block; time and comment
 *     are pre-filled, the issue is locked (Jira doesn't support moving a
 *     worklog between issues from the API), and a Delete button is shown.
 */

import QtQuick
import org.kde.kirigami as Kirigami
import QtQuick.Layouts
import QtQuick.Controls as QQC2
import org.kde.plasma.components as PlasmaComponents3

Item {
    id: dlg

    property var store              // Jira instance 1
    property var store2: null       // Jira instance 2 (optional)
    property bool store2Enabled: false
    // Which Jira tab is active: 0 = instance 1, 1 = instance 2. The picker,
    // the create and the store callbacks all route through _activeStore.
    property int activeTab: 0
    readonly property var _activeStore: (activeTab === 1 && store2) ? store2 : store
    readonly property int _vActive: _activeStore ? _activeStore.version : 0

    // Picker sort: "remaining" (horas desc), "key" (código), "status".
    property string sortMode: "remaining"

    property bool isEdit: false
    property var editingEntry: null
    property string detectedBannerText: ""
    property string filterScope: "my-open"   // "my-open", "my-all", "all-open", "all-recent"

    property real startMs: 0
    property real endMs: 0
    property string selectedIssueKey: ""
    property string selectedIssueSummary: ""

    property bool loading: false
    property string statusText: ""
    property color statusColor: Kirigami.Theme.textColor

    signal saved()
    signal deleted()

    visible: false
    z: 1000

    // Grab keyboard focus when visible so Escape closes the modal.
    focus: visible
    Keys.onEscapePressed: function(event) {
        if (!dlg.loading) {
            dlg.visible = false;
            event.accepted = true;
        }
    }

    function openCreate(dayMs, sMs, eMs) {
        isEdit = false;
        editingEntry = null;
        detectedBannerText = "";
        filterScope = (plasmoid && plasmoid.configuration && plasmoid.configuration.worklogPickerPreset) || "my-open";
        activeTab = 0;
        startMs = sMs;
        endMs = eMs;
        commentArea.text = "";
        selectedIssueKey = "";
        selectedIssueSummary = "";
        searchField.text = "";
        statusText = "";
        visible = true;
        jiraTabs.currentIndex = 0;   // reset tab to Jira 1 (imperative, see TabBar)
        dlg.forceActiveFocus();
        _refreshPicker();
        // Warm the second instance's list too so switching tabs is instant.
        if (store2Enabled && store2) store2.fetchAssignableIssues(function(ok) {});
    }

    // instanceIndex: 0 = Jira 1, 1 = Jira 2 (the block being edited belongs
    // to that instance, so the tab is locked to it).
    function openEdit(entry, instanceIndex) {
        isEdit = true;
        editingEntry = entry;
        detectedBannerText = "";
        activeTab = (instanceIndex === 1) ? 1 : 0;
        startMs = entry.started;
        endMs = entry.started + entry.durationSec * 1000;
        commentArea.text = entry.comment || "";
        selectedIssueKey = entry.issueKey;
        selectedIssueSummary = entry.issueSummary || "";
        searchField.text = "";
        statusText = "";
        visible = true;
        jiraTabs.currentIndex = dlg.activeTab;
        dlg.forceActiveFocus();
    }

    function openFromClockify(clockifyEntry) {
        if (!clockifyEntry) return;
        isEdit = false;
        editingEntry = null;
        startMs = clockifyEntry.started;
        endMs = clockifyEntry.started + (clockifyEntry.durationSec || 1800) * 1000;

        var desc = (clockifyEntry.description || "").trim();
        var proj = (clockifyEntry.projectName || "").trim();
        var fullRaw = desc + " " + proj;

        // Detect Jira issue key: e.g. PS-201, COMARB-45, TOY-12, CP-1234, ABC-999
        var m = fullRaw.match(/\b([A-Za-z][A-Za-z0-9_]+-\d+)\b/);
        var detectedKey = m ? m[1].toUpperCase() : "";

        // Default to tab 0 (or check Clockify project mapping first)
        var targetTab = 0;
        var j2ProjId = (plasmoid && plasmoid.configuration && plasmoid.configuration.jira2ClockifyProjectId) || "";
        var entryProjId = clockifyEntry.projectId || "";
        if (store2Enabled && store2 && entryProjId.length > 0 && j2ProjId.length > 0 && entryProjId === j2ProjId) {
            targetTab = 1;
        }

        activeTab = targetTab;
        selectedIssueKey = detectedKey;
        selectedIssueSummary = "";
        searchField.text = "";
        statusText = "";
        commentArea.text = desc;

        function updateBanner(tabIdx, ticketKey, ticketSummary) {
            var jName = (tabIdx === 1 && plasmoid && plasmoid.configuration && plasmoid.configuration.jira2Name)
                        ? plasmoid.configuration.jira2Name
                        : ((plasmoid && plasmoid.configuration && plasmoid.configuration.jira1Name) || i18n("Jira"));
            if (ticketKey && ticketKey.length > 0) {
                var sStr = ticketSummary ? (" (" + ticketSummary + ")") : "";
                dlg.detectedBannerText = i18n("💡 Se detectó el ticket %1%2 para %3. Verificá los datos antes de imputar:", ticketKey, sStr, jName);
            } else {
                dlg.detectedBannerText = i18n("ℹ️ Seleccioná el ticket en Jira para imputar este registro de Clockify:");
            }
        }

        updateBanner(targetTab, detectedKey, "");

        visible = true;
        jiraTabs.currentIndex = targetTab;
        dlg.forceActiveFocus();
        _refreshPicker();

        if (store2Enabled && store2) store2.fetchAssignableIssues(function(ok) {});

        // Asynchronous dynamic validation across Jira instances (fully agnostic of project/instance names)
        if (detectedKey.length > 0 && store2Enabled && store2) {
            // Check Jira 1 and Jira 2 via direct API validation
            if (store && store.validateIssueKey) {
                store.validateIssueKey(detectedKey, function(ok1, data1) {
                    if (ok1 && data1) {
                        // Ticket belongs to Jira 1
                        dlg.activeTab = 0;
                        jiraTabs.currentIndex = 0;
                        dlg.selectedIssueKey = data1.key;
                        dlg.selectedIssueSummary = data1.summary || "";
                        updateBanner(0, data1.key, data1.summary);
                    } else if (store2 && store2.validateIssueKey) {
                        // Not in Jira 1, test Jira 2
                        store2.validateIssueKey(detectedKey, function(ok2, data2) {
                            if (ok2 && data2) {
                                dlg.activeTab = 1;
                                jiraTabs.currentIndex = 1;
                                dlg.selectedIssueKey = data2.key;
                                dlg.selectedIssueSummary = data2.summary || "";
                                updateBanner(1, data2.key, data2.summary);
                                dlg._refreshPicker();
                            }
                        });
                    }
                });
            }
        } else if (detectedKey.length > 0 && store && store.validateIssueKey) {
            store.validateIssueKey(detectedKey, function(ok1, data1) {
                if (ok1 && data1) {
                    dlg.selectedIssueKey = data1.key;
                    dlg.selectedIssueSummary = data1.summary || "";
                    updateBanner(0, data1.key, data1.summary);
                }
            });
        }
    }

    function _refreshPicker() {
        var s = dlg._activeStore;
        if (!s) return;
        dlg.loading = true;
        s.fetchAssignableIssues(dlg.filterScope, function(ok) {
            dlg.loading = false;
            if (!ok) {
                statusText = i18n("No se pudo cargar la lista de issues.");
                statusColor = Kirigami.Theme.negativeTextColor;
            } else if (dlg.selectedIssueKey.length > 0 && !dlg.selectedIssueSummary && s.assignableIssues) {
                for (var i = 0; i < s.assignableIssues.length; i++) {
                    if (s.assignableIssues[i].key === dlg.selectedIssueKey) {
                        dlg.selectedIssueSummary = s.assignableIssues[i].summary || "";
                        break;
                    }
                }
            }
        });
    }

    // Filter + sort the active store's assignable issues for the picker.
    function _recentIssues() {
        var s = dlg._activeStore;
        if (!s || !s.worklogs || s.worklogs.length === 0) return [];
        var seen = {};
        var recents = [];
        var sorted = s.worklogs.slice().sort(function(a, b) { return b.started - a.started; });
        for (var i = 0; i < sorted.length; i++) {
            var w = sorted[i];
            if (w.issueKey && !seen[w.issueKey]) {
                seen[w.issueKey] = true;
                recents.push({ key: w.issueKey, summary: w.issueSummary || "" });
                if (recents.length >= 5) break;
            }
        }
        return recents;
    }

    function _pickerRows() {
        var s = dlg._activeStore;
        var arr = (s && s.assignableIssues) ? s.assignableIssues.slice() : [];
        var q = (searchField.text || "").trim().toLowerCase();
        if (q.length > 0) {
            arr = arr.filter(function(it) {
                var hay = (it.key + " " + it.summary + " " + it.issuetype + " " + it.status).toLowerCase();
                return hay.indexOf(q) >= 0;
            });
        }
        if (dlg.sortMode === "remaining") {
            arr.sort(function(a, b) { return (b.remainingSec || 0) - (a.remainingSec || 0); });
        } else if (dlg.sortMode === "status") {
            arr.sort(function(a, b) { return ("" + a.status).localeCompare("" + b.status); });
        } else {
            arr.sort(function(a, b) { return ("" + a.key).localeCompare("" + b.key); });
        }
        if (dlg.selectedIssueKey && dlg.selectedIssueKey.length > 0) {
            var found = false;
            for (var f = 0; f < arr.length; f++) {
                if (arr[f].key === dlg.selectedIssueKey) { found = true; break; }
            }
            if (!found) {
                arr.unshift({
                    key: dlg.selectedIssueKey,
                    summary: dlg.selectedIssueSummary || i18n("(Ticket detectado / cerrado)"),
                    issuetype: "",
                    status: i18n("Cerrado / Otro"),
                    remainingSec: 0
                });
            }
        }
        return arr;
    }

    function _fmtTime(ms) {
        var d = new Date(ms);
        var h = d.getHours();
        var m = d.getMinutes();
        return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
    }
    function _adjust(ms, deltaMin) {
        return ms + deltaMin * 60000;
    }
    // Parses "HH:MM" from a TextField and applies the hour/minute pair to
    // dlg.startMs or dlg.endMs (preserving the date part). On invalid
    // input we just refuse — the TextField's binding-via-onChanged
    // re-formats the value back to the current ms.
    function _applyTimeText(text, isStart) {
        if (!text) return false;
        var m = text.match(/^\s*(\d{1,2})\s*:\s*(\d{1,2})\s*$/);
        if (!m) return false;
        var hh = parseInt(m[1], 10);
        var mm = parseInt(m[2], 10);
        if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return false;
        var d = new Date(isStart ? startMs : endMs);
        d.setHours(hh, mm, 0, 0);
        var newMs = d.getTime();
        if (isStart) {
            if (newMs >= endMs) return false;   // keep start < end
            startMs = newMs;
        } else {
            if (newMs <= startMs) return false; // keep end > start
            endMs = newMs;
        }
        return true;
    }
    function _durationSec() { return Math.max(60, Math.round((endMs - startMs) / 1000)); }
    function _fmtDuration(sec) {
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        if (h > 0 && m > 0) return h + "h " + m + "m";
        if (h > 0)          return h + "h";
        return m + "m";
    }

    // -------- backdrop --------
    Rectangle {
        anchors.fill: parent
        color: "#000000"
        opacity: 0.55
        MouseArea { anchors.fill: parent; onClicked: if (!dlg.loading) dlg.visible = false }
    }

    // -------- card --------
    // Size taken from the configurable worklogModalWidth/Height kcfgs,
    // capped at the parent's available size minus a small margin so the
    // modal never spills outside the popup.
    Rectangle {
        anchors.centerIn: parent
        width: Math.min(plasmoid.configuration.worklogModalWidth || 720,
                        Math.max(420, parent.width  - 24))
        height: Math.min(plasmoid.configuration.worklogModalHeight || 520,
                        Math.max(360, parent.height - 36))
        color: Kirigami.Theme.backgroundColor
        border.color: Kirigami.Theme.textColor
        border.width: 1
        radius: 4

        MouseArea { anchors.fill: parent }

        ColumnLayout {
            anchors.fill: parent
            anchors.margins: 10
            spacing: Kirigami.Units.smallSpacing

            // Header
            RowLayout {
                Layout.fillWidth: true
                PlasmaComponents3.Label {
                    Layout.fillWidth: true
                    text: dlg.isEdit
                          ? i18n("Editar worklog")
                          : (dlg.detectedBannerText.length > 0 ? i18n("Imputar en Jira desde Clockify") : i18n("Nuevo worklog"))
                    font.bold: true
                }
                PlasmaComponents3.ToolButton {
                    icon.name: "window-close"
                    enabled: !dlg.loading
                    onClicked: dlg.visible = false
                }
            }

            // Smart detection banner (when opened from Clockify)
            Rectangle {
                Layout.fillWidth: true
                visible: dlg.detectedBannerText.length > 0
                radius: 4
                color: Qt.rgba(Kirigami.Theme.highlightColor.r,
                               Kirigami.Theme.highlightColor.g,
                               Kirigami.Theme.highlightColor.b, 0.18)
                border.width: 1
                border.color: Kirigami.Theme.highlightColor
                implicitHeight: bannerLayout.implicitHeight + 10

                RowLayout {
                    id: bannerLayout
                    anchors.fill: parent
                    anchors.margins: 6
                    spacing: 8

                    Kirigami.Icon {
                        source: "dialog-information"
                        Layout.preferredWidth: 18
                        Layout.preferredHeight: 18
                        color: Kirigami.Theme.highlightColor
                    }
                    PlasmaComponents3.Label {
                        Layout.fillWidth: true
                        text: dlg.detectedBannerText
                        wrapMode: Text.WordWrap
                        font.bold: true
                        font.pixelSize: Kirigami.Theme.smallFont.pixelSize
                    }
                }
            }

            // Date + time bar
            RowLayout {
                Layout.fillWidth: true
                spacing: Kirigami.Units.smallSpacing
                PlasmaComponents3.Label {
                    text: {
                        if (!dlg.startMs) return "";
                        var d = new Date(dlg.startMs);
                        var names = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
                        return names[d.getDay()] + " " + d.getDate() + "/" +
                               ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear();
                    }
                    font.bold: true
                }
                Item { Layout.fillWidth: true }

                // Start time
                PlasmaComponents3.Label { text: i18n("Inicio:"); opacity: 0.7 }
                PlasmaComponents3.ToolButton {
                    icon.name: "list-remove"
                    onClicked: dlg.startMs = dlg._adjust(dlg.startMs, -30)
                }
                QQC2.TextField {
                    id: startTimeField
                    Layout.preferredWidth: 60
                    horizontalAlignment: Text.AlignHCenter
                    font.family: "monospace"
                    inputMask: "99:99;_"
                    text: dlg._fmtTime(dlg.startMs)
                    onEditingFinished: {
                        if (!dlg._applyTimeText(text, true)) {
                            text = dlg._fmtTime(dlg.startMs);   // bounce back if invalid
                        }
                    }
                    // External changes (via ± buttons) should re-format the
                    // field — but only when the field isn't being edited,
                    // so we don't yank the cursor while the user types.
                    Connections {
                        target: dlg
                        function onStartMsChanged() {
                            if (!startTimeField.activeFocus) {
                                startTimeField.text = dlg._fmtTime(dlg.startMs);
                            }
                        }
                    }
                }
                PlasmaComponents3.ToolButton {
                    icon.name: "list-add"
                    onClicked: {
                        var next = dlg._adjust(dlg.startMs, 30);
                        if (next < dlg.endMs) dlg.startMs = next;
                    }
                }

                Item { Layout.preferredWidth: 16 }

                // End time
                PlasmaComponents3.Label { text: i18n("Fin:"); opacity: 0.7 }
                PlasmaComponents3.ToolButton {
                    icon.name: "list-remove"
                    onClicked: {
                        var prev = dlg._adjust(dlg.endMs, -30);
                        if (prev > dlg.startMs) dlg.endMs = prev;
                    }
                }
                QQC2.TextField {
                    id: endTimeField
                    Layout.preferredWidth: 60
                    horizontalAlignment: Text.AlignHCenter
                    font.family: "monospace"
                    inputMask: "99:99;_"
                    text: dlg._fmtTime(dlg.endMs)
                    onEditingFinished: {
                        if (!dlg._applyTimeText(text, false)) {
                            text = dlg._fmtTime(dlg.endMs);
                        }
                    }
                    Connections {
                        target: dlg
                        function onEndMsChanged() {
                            if (!endTimeField.activeFocus) {
                                endTimeField.text = dlg._fmtTime(dlg.endMs);
                            }
                        }
                    }
                }
                PlasmaComponents3.ToolButton {
                    icon.name: "list-add"
                    onClicked: dlg.endMs = dlg._adjust(dlg.endMs, 30)
                }
            }

            // Duration moved out of the time row so resizing it (4h → 4h 30m)
            // doesn't shift the +/- buttons. Aligned right under the Fin
            // group so it's still visually anchored to the duration.
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                horizontalAlignment: Text.AlignRight
                text: i18n("Duración: %1", dlg._fmtDuration(dlg._durationSec()))
                opacity: 0.65
                font.pixelSize: Kirigami.Theme.smallFont.pixelSize
            }

            // Issue picker (create mode) or fixed label (edit mode).
            PlasmaComponents3.Label { text: i18n("Issue"); opacity: 0.7 }
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                visible: dlg.isEdit
                text: dlg.editingEntry
                      ? ("[" + dlg.editingEntry.issueKey + "] " + (dlg.editingEntry.issueSummary || ""))
                      : ""
                font.bold: true
                wrapMode: Text.WordWrap
            }

            // Jira instance tabs — only when a second Jira is enabled and
            // we're creating (edit locks to the block's own instance).
            // currentIndex is set imperatively from openCreate/openEdit (not
            // bound) — a user click sets it internally and would otherwise
            // break a `currentIndex:` binding, leaving the tab out of sync.
            QQC2.TabBar {
                id: jiraTabs
                Layout.fillWidth: true
                visible: dlg.store2Enabled && !dlg.isEdit
                onCurrentIndexChanged: {
                    if (currentIndex === dlg.activeTab) return;
                    dlg.activeTab = currentIndex;
                    dlg.selectedIssueKey = "";
                    dlg.selectedIssueSummary = "";
                    dlg._refreshPicker();
                }
                QQC2.TabButton { text: (plasmoid && plasmoid.configuration && plasmoid.configuration.jira1Name) ? plasmoid.configuration.jira1Name : i18n("Jira 1") }
                QQC2.TabButton { text: (plasmoid && plasmoid.configuration && plasmoid.configuration.jira2Name) ? plasmoid.configuration.jira2Name : i18n("Jira 2") }
            }

            RowLayout {
                Layout.fillWidth: true
                visible: !dlg.isEdit
                spacing: Kirigami.Units.smallSpacing

                Kirigami.Icon {
                    source: "search"
                    Layout.preferredWidth: 16
                    Layout.preferredHeight: 16
                }
                PlasmaComponents3.TextField {
                    id: searchField
                    Layout.fillWidth: true
                    placeholderText: i18n("Filtrar o escribir ticket (ej. PS-215)…")
                    onAccepted: {
                        var q = searchField.text.trim().toUpperCase();
                        var m = q.match(/\b([A-Za-z][A-Za-z0-9_]+-\d+)\b/);
                        if (m && dlg._activeStore && dlg._activeStore.validateIssueKey) {
                            var key = m[1];
                            dlg._activeStore.validateIssueKey(key, function(ok, data) {
                                if (ok && data) {
                                    dlg.selectedIssueKey = data.key;
                                    dlg.selectedIssueSummary = data.summary || "";
                                }
                            });
                        }
                    }
                }
                // Scope filter: My Open / My All / All Open / All Recent / Custom
                QQC2.ComboBox {
                    id: scopeCombo
                    Layout.preferredWidth: 145
                    textRole: "label"
                    model: [
                        { key: "my-open",    label: i18n("Mis abiertas") },
                        { key: "my-all",     label: i18n("Mis tareas (todas)") },
                        { key: "all-open",   label: i18n("Todas abiertas (equipo)") },
                        { key: "all-recent", label: i18n("Recientes de todos") },
                        { key: "custom",     label: i18n("JQL Configurado") }
                    ]
                    currentIndex: {
                        for (var i = 0; i < model.length; i++) {
                            if (model[i].key === dlg.filterScope) return i;
                        }
                        return 0;
                    }
                    onActivated: function(idx) {
                        dlg.filterScope = scopeCombo.model[idx].key;
                        dlg._refreshPicker();
                    }
                    PlasmaComponents3.ToolTip.text: i18n("Filtro de asignación y estado (abiertas, cerradas o de otros compañeros)")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 400
                }
                // Sort order: hours desc / code / status.
                QQC2.ComboBox {
                    id: sortCombo
                    Layout.preferredWidth: 135
                    textRole: "label"
                    model: [
                        { key: "remaining", label: i18n("Horas (desc)") },
                        { key: "key",       label: i18n("Código") },
                        { key: "status",    label: i18n("Estado") }
                    ]
                    currentIndex: {
                        if (dlg.sortMode === "key") return 1;
                        if (dlg.sortMode === "status") return 2;
                        return 0;
                    }
                    onActivated: function(idx) { dlg.sortMode = sortCombo.model[idx].key; }
                    PlasmaComponents3.ToolTip.text: i18n("Ordenar la lista")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 500
                }
                PlasmaComponents3.ToolButton {
                    icon.name: "view-refresh"
                    enabled: !dlg.loading
                    onClicked: dlg._refreshPicker()
                    PlasmaComponents3.ToolTip.text: i18n("Recargar JQL")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 500
                }
            }

            // Recent issues chips
            RowLayout {
                Layout.fillWidth: true
                visible: !dlg.isEdit && dlg._recentIssues().length > 0
                spacing: 6

                PlasmaComponents3.Label {
                    text: i18n("Recientes:")
                    font.pixelSize: Kirigami.Theme.smallFont.pixelSize
                    opacity: 0.7
                }

                Repeater {
                    model: (dlg._vActive, dlg._recentIssues())
                    Rectangle {
                        radius: 4
                        implicitWidth: chipLabel.implicitWidth + 14
                        implicitHeight: chipLabel.implicitHeight + 6
                        color: dlg.selectedIssueKey === modelData.key
                               ? Qt.rgba(Kirigami.Theme.highlightColor.r,
                                         Kirigami.Theme.highlightColor.g,
                                         Kirigami.Theme.highlightColor.b, 0.4)
                               : (chipMouse.containsMouse
                                  ? Qt.rgba(1, 1, 1, 0.12)
                                  : Qt.rgba(1, 1, 1, 0.06))
                        border.width: 1
                        border.color: dlg.selectedIssueKey === modelData.key
                                      ? Kirigami.Theme.highlightColor
                                      : Qt.rgba(1, 1, 1, 0.18)

                        PlasmaComponents3.Label {
                            id: chipLabel
                            anchors.centerIn: parent
                            text: modelData.key
                            font.family: "monospace"
                            font.bold: dlg.selectedIssueKey === modelData.key
                            font.pixelSize: Kirigami.Theme.smallFont.pixelSize
                        }

                        MouseArea {
                            id: chipMouse
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: {
                                dlg.selectedIssueKey = modelData.key;
                                dlg.selectedIssueSummary = modelData.summary;
                            }
                            PlasmaComponents3.ToolTip.text: modelData.key + (modelData.summary ? (" — " + modelData.summary) : "")
                            PlasmaComponents3.ToolTip.visible: containsMouse && !!modelData.summary
                            PlasmaComponents3.ToolTip.delay: 300
                        }
                    }
                }

                Item { Layout.fillWidth: true }
            }

            QQC2.ScrollView {
                Layout.fillWidth: true
                Layout.preferredHeight: 180
                visible: !dlg.isEdit
                clip: true

                ListView {
                    id: pickerList
                    spacing: 2
                    model: (dlg._vActive, dlg.sortMode, searchField.text, dlg._pickerRows())
                    delegate: Rectangle {
                        width: pickerList.width
                        height: row.implicitHeight + 6
                        color: dlg.selectedIssueKey === modelData.key
                               ? Qt.rgba(Kirigami.Theme.highlightColor.r,
                                         Kirigami.Theme.highlightColor.g,
                                         Kirigami.Theme.highlightColor.b, 0.35)
                               : (rowMouse.containsMouse
                                  ? Qt.rgba(1, 1, 1, 0.06)
                                  : "transparent")
                        radius: 2
                        RowLayout {
                            id: row
                            anchors.fill: parent
                            anchors.margins: 4
                            spacing: 6
                            PlasmaComponents3.Label {
                                text: modelData.key
                                font.family: "monospace"
                                font.bold: true
                                Layout.preferredWidth: 90
                            }
                            PlasmaComponents3.Label {
                                Layout.fillWidth: true
                                text: modelData.summary
                                elide: Text.ElideRight
                            }
                            PlasmaComponents3.Label {
                                text: {
                                    var parts = [];
                                    if (modelData.issuetype) parts.push(modelData.issuetype);
                                    if (modelData.status)    parts.push(modelData.status);
                                    if (modelData.remainingSec > 0)
                                        parts.push(dlg._fmtDuration(modelData.remainingSec));
                                    return parts.join(" · ");
                                }
                                opacity: 0.6
                                font.pixelSize: Kirigami.Theme.smallFont.pixelSize
                            }
                        }
                        MouseArea {
                            id: rowMouse
                            anchors.fill: parent
                            hoverEnabled: true
                            onClicked: {
                                dlg.selectedIssueKey = modelData.key;
                                dlg.selectedIssueSummary = modelData.summary;
                            }
                        }
                    }

                    PlasmaComponents3.Label {
                        anchors.centerIn: parent
                        visible: pickerList.count === 0 && !dlg.loading
                        text: i18n("Sin resultados. Ajustá el JQL en Configurar → Jira.")
                        opacity: 0.55
                    }
                    PlasmaComponents3.BusyIndicator {
                        anchors.centerIn: parent
                        running: dlg.loading
                        visible: running
                    }
                }
            }

            // Selected issue echo (create mode).
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                visible: !dlg.isEdit && dlg.selectedIssueKey.length > 0
                text: i18n("Seleccionada: %1 — %2",
                           dlg.selectedIssueKey, dlg.selectedIssueSummary)
                opacity: 0.85
                wrapMode: Text.WordWrap
            }

            // Comment
            PlasmaComponents3.Label { text: i18n("Comentario"); opacity: 0.7 }
            QQC2.ScrollView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                clip: true
                QQC2.TextArea {
                    id: commentArea
                    placeholderText: i18n("Notas opcionales sobre este worklog…")
                    selectByMouse: true
                    wrapMode: TextEdit.Wrap
                    font.pixelSize: 12
                }
            }

            PlasmaComponents3.Label {
                Layout.fillWidth: true
                visible: dlg.statusText.length > 0
                text: dlg.statusText
                color: dlg.statusColor
                wrapMode: Text.WordWrap
            }

            // Footer actions
            RowLayout {
                Layout.fillWidth: true
                PlasmaComponents3.BusyIndicator {
                    visible: dlg.loading
                    running: visible
                    Layout.preferredWidth: 18
                    Layout.preferredHeight: 18
                }
                Item { Layout.fillWidth: true }
                PlasmaComponents3.Button {
                    visible: dlg.isEdit
                    enabled: !dlg.loading
                    icon.name: "edit-delete"
                    text: i18n("Eliminar")
                    onClicked: {
                        if (!dlg.editingEntry) return;
                        dlg.loading = true;
                        dlg.statusText = i18n("Eliminando…");
                        dlg._activeStore.deleteWorklog(dlg.editingEntry.issueKey, dlg.editingEntry.id);
                    }
                }
                PlasmaComponents3.Button {
                    text: i18n("Cancelar")
                    enabled: !dlg.loading
                    onClicked: dlg.visible = false
                }
                PlasmaComponents3.Button {
                    text: dlg.isEdit
                          ? i18n("Guardar")
                          : (dlg.detectedBannerText.length > 0 ? i18n("Imputar en Jira") : i18n("Crear"))
                    enabled: !dlg.loading &&
                             (dlg.isEdit || dlg.selectedIssueKey.length > 0) &&
                             dlg.endMs > dlg.startMs
                    icon.name: dlg.detectedBannerText.length > 0 ? "arrow-right" : "document-save"
                    onClicked: {
                        dlg.loading = true;
                        dlg.statusText = dlg.isEdit
                                         ? i18n("Guardando…")
                                         : (dlg.detectedBannerText.length > 0 ? i18n("Imputando en Jira…") : i18n("Creando…"));
                        dlg.statusColor = Kirigami.Theme.textColor;
                        var dur = dlg._durationSec();
                        if (dlg.isEdit) {
                            dlg._activeStore.updateWorklog(
                                dlg.editingEntry.issueKey,
                                dlg.editingEntry.id,
                                new Date(dlg.startMs),
                                dur,
                                commentArea.text || ""
                            );
                        } else {
                            dlg._activeStore.createWorklog(
                                dlg.selectedIssueKey,
                                new Date(dlg.startMs),
                                dur,
                                commentArea.text || ""
                            );
                        }
                    }
                }
            }
        }
    }

    // -------- store callbacks --------
    // Target follows the active tab so both instances' create/update/delete
    // results land here (the modal is single-flight, so the target won't
    // switch mid-operation).
    Connections {
        target: dlg._activeStore
        function onCreateFinished(ok, err) {
            dlg.loading = false;
            if (ok) {
                dlg.statusText = i18n("Creado.");
                dlg.statusColor = Kirigami.Theme.positiveTextColor;
                dlg.visible = false;
                dlg.saved();
            } else {
                dlg.statusText = i18n("Error: %1", err);
                dlg.statusColor = Kirigami.Theme.negativeTextColor;
            }
        }
        function onUpdateFinished(ok, err) {
            dlg.loading = false;
            if (ok) {
                dlg.statusText = i18n("Guardado.");
                dlg.statusColor = Kirigami.Theme.positiveTextColor;
                dlg.visible = false;
                dlg.saved();
            } else {
                dlg.statusText = i18n("Error: %1", err);
                dlg.statusColor = Kirigami.Theme.negativeTextColor;
            }
        }
        function onDeleteFinished(ok, err) {
            dlg.loading = false;
            if (ok) {
                dlg.visible = false;
                dlg.deleted();
            } else {
                dlg.statusText = i18n("Error al eliminar: %1", err);
                dlg.statusColor = Kirigami.Theme.negativeTextColor;
            }
        }
    }
}
