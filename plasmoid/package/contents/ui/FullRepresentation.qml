/*
 * FullRepresentation.qml - popup contents.
 *
 * Header   : title, week nav (← Today →), week label, view-mode toggle
 *            (9h ↔ 24h), sync ↻, debug ⓘ, pin 📌.
 * Body     : WorklogCalendar wired to both stores; emits separate
 *            create/edit signals for Jira and Clockify entries.
 * Footer   : week-total + (in jira-clockify mode) "Sync Jira → Clockify"
 *            button, mode hamburger menu (Jira / Jira-Clockify / Clockify),
 *            Configure… button.
 */

import QtQuick
import org.kde.kirigami as Kirigami
import QtQuick.Layouts
import QtQuick.Controls as QQC2
import org.kde.plasma.plasmoid
import org.kde.plasma.components as PlasmaComponents3

Item {
    id: full

    property var jiraStore
    property var jira2Store
    property var clockifyStore
    property var googleStore

    property date currentWeekStart: _sundayOf(new Date())

    // Names & active instance for Jira
    readonly property string jira1Name: (plasmoid.configuration.jira1Name && plasmoid.configuration.jira1Name.trim().length > 0)
                                        ? plasmoid.configuration.jira1Name.trim()
                                        : i18n("Jira 1")
    readonly property string jira2Name: (plasmoid.configuration.jira2Name && plasmoid.configuration.jira2Name.trim().length > 0)
                                        ? plasmoid.configuration.jira2Name.trim()
                                        : i18n("Jira 2")

    readonly property int bottomJiraInstance: plasmoid.configuration.worklogBottomJiraInstance === 2 ? 2 : 1
    readonly property var _bottomJiraStore: (bottomJiraInstance === 2 && _showJira2 && !!jira2Store) ? jira2Store : jiraStore
    readonly property string _bottomJiraName: (bottomJiraInstance === 2 && _showJira2) ? jira2Name : jira1Name
    readonly property color _bottomJiraColor: (bottomJiraInstance === 2 && _showJira2)
        ? (plasmoid.configuration.jira2BlockColor || "#26a69a")
        : (plasmoid.configuration.jira1BlockColor || "#9b91e6")
    readonly property int _vJira: jiraStore ? jiraStore.version : 0
    readonly property int _vJira2: jira2Store ? jira2Store.version : 0
    readonly property int _vClockify: clockifyStore ? clockifyStore.version : 0
    readonly property int _vGoogle: googleStore ? googleStore.version : 0

    // Second Jira instance is active only when enabled and we're in a mode
    // that shows Jira.
    readonly property bool _showJira2:
        plasmoid.configuration.jira2Enabled === true && _showJira && !!jira2Store

    // Whether Google Calendar event blocks are shown on the grid.
    readonly property bool _showGoogleEvents:
        plasmoid.configuration.googleCalEnabled === true

    readonly property string source: plasmoid.configuration.worklogSource || "jira"
    readonly property bool _isCombined: source === "jira-clockify"
    readonly property bool _showJira: source === "jira" || source === "jira-clockify"
    readonly property bool _showClockify: source === "clockify" || source === "jira-clockify"

    // Transient status text driven by sync flows. The status label's text
    // is a *binding* on these three values — never assigned imperatively
    // (doing so would clobber the binding, which is what made the message
    // stick previously).
    property string _statusOverride: ""
    property color  _statusOverrideColor: Kirigami.Theme.textColor
    property bool   _statusOverrideHoldsError: false

    Timer {
        id: _clearStatusTimer
        interval: 6000
        onTriggered: {
            full._statusOverride = "";
            full._statusOverrideHoldsError = false;
        }
    }

    readonly property int autoSyncSec: (plasmoid.configuration.worklogAutoSyncInterval !== undefined)
                                       ? plasmoid.configuration.worklogAutoSyncInterval
                                       : 60

    Timer {
        id: autoSyncTimer
        interval: Math.max(10, full.autoSyncSec) * 1000
        running: full.autoSyncSec > 0 && full.visible
        repeat: true
        onTriggered: {
            if (!((jiraStore && jiraStore.loading) || (jira2Store && jira2Store.loading) || (clockifyStore && clockifyStore.loading))) {
                full.syncNow();
            }
        }
    }
    function _setStatus(text, isError) {
        _statusOverride = text;
        _statusOverrideColor = isError ? Kirigami.Theme.negativeTextColor
                                        : Kirigami.Theme.positiveTextColor;
        _statusOverrideHoldsError = !!isError;
        _clearStatusTimer.restart();
    }

    function _sundayOf(d) {
        var c = new Date(d);
        c.setHours(0, 0, 0, 0);
        c.setDate(c.getDate() - c.getDay());
        return c;
    }
    function _formatWeekLabel(start) {
        var end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
        var months = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
        return start.getDate() + " " + months[start.getMonth()] + " — " +
               end.getDate()   + " " + months[end.getMonth()] + " " + end.getFullYear();
    }

    function _getWeeklyBreakdownText() {
        var lines = [];
        // Jira 1
        if (full._showJira && jiraStore && jiraStore.worklogs.length > 0) {
            var j1Map = {};
            for (var i = 0; i < jiraStore.worklogs.length; i++) {
                var w1 = jiraStore.worklogs[i];
                var k1 = w1.issueKey || "Sin ticket";
                if (!j1Map[k1]) j1Map[k1] = { key: k1, summary: w1.issueSummary || "", sec: 0 };
                j1Map[k1].sec += w1.durationSec;
            }
            var j1Arr = [];
            for (var key1 in j1Map) j1Arr.push(j1Map[key1]);
            j1Arr.sort(function(a, b) { return b.sec - a.sec; });
            lines.push(full.jira1Name + ":");
            for (var a = 0; a < j1Arr.length; a++) {
                var it1 = j1Arr[a];
                var h1 = Math.floor(it1.sec / 3600);
                var m1 = Math.floor((it1.sec % 3600) / 60);
                var d1 = (h1 > 0 ? h1 + "h " : "") + (m1 > 0 || h1 === 0 ? m1 + "m" : "");
                var s1 = it1.summary.length > 28 ? (it1.summary.substring(0, 25) + "…") : it1.summary;
                lines.push("  • " + it1.key + (s1 ? (" (" + s1 + ")") : "") + ": " + d1);
            }
        }
        // Jira 2
        if (full._showJira2 && jira2Store && jira2Store.worklogs.length > 0) {
            if (lines.length > 0) lines.push("");
            var j2Map = {};
            for (var j = 0; j < jira2Store.worklogs.length; j++) {
                var w2 = jira2Store.worklogs[j];
                var k2 = w2.issueKey || "Sin ticket";
                if (!j2Map[k2]) j2Map[k2] = { key: k2, summary: w2.issueSummary || "", sec: 0 };
                j2Map[k2].sec += w2.durationSec;
            }
            var j2Arr = [];
            for (var key2 in j2Map) j2Arr.push(j2Map[key2]);
            j2Arr.sort(function(a, b) { return b.sec - a.sec; });
            lines.push(full.jira2Name + ":");
            for (var b = 0; b < j2Arr.length; b++) {
                var it2 = j2Arr[b];
                var h2 = Math.floor(it2.sec / 3600);
                var m2 = Math.floor((it2.sec % 3600) / 60);
                var d2 = (h2 > 0 ? h2 + "h " : "") + (m2 > 0 || h2 === 0 ? m2 + "m" : "");
                var s2 = it2.summary.length > 28 ? (it2.summary.substring(0, 25) + "…") : it2.summary;
                lines.push("  • " + it2.key + (s2 ? (" (" + s2 + ")") : "") + ": " + d2);
            }
        }
        // Clockify
        if (full._showClockify && clockifyStore && clockifyStore.entries.length > 0) {
            if (lines.length > 0) lines.push("");
            var cMap = {};
            for (var k = 0; k < clockifyStore.entries.length; k++) {
                var e = clockifyStore.entries[k];
                var pk = e.projectName || e.description || "Sin proyecto";
                if (!cMap[pk]) cMap[pk] = { name: pk, sec: 0 };
                cMap[pk].sec += e.durationSec;
            }
            var cArr = [];
            for (var cKey in cMap) cArr.push(cMap[cKey]);
            cArr.sort(function(a, b) { return b.sec - a.sec; });
            lines.push("Clockify:");
            for (var c = 0; c < cArr.length; c++) {
                var itC = cArr[c];
                var hc = Math.floor(itC.sec / 3600);
                var mc = Math.floor((itC.sec % 3600) / 60);
                var dC = (hc > 0 ? hc + "h " : "") + (mc > 0 || hc === 0 ? mc + "m" : "");
                lines.push("  • " + itC.name + ": " + dC);
            }
        }
        return lines.length > 0 ? lines.join("\n") : i18n("Sin horas registradas esta semana");
    }

    // The bottom panel (below the calendar) is available in EVERY mode and
    // can show one of three views: Sprint/Horas rings, subtask table, or
    // monthly heatmap. A vertical switch on its right cycles between them
    // (order: rings → subtasks → heatmap). The whole panel can be hidden
    // via worklogShowSprintGauges (master toggle). The middle view is
    // gated by worklogShowSubtaskTable so users who don't want it get the
    // old two-way behaviour.
    readonly property bool _showBottomPanel:
        plasmoid.configuration.worklogShowSprintGauges !== false
    readonly property bool _showSubtaskTable:
        plasmoid.configuration.worklogShowSubtaskTable !== false

    // Available views, in switch order. "subtasks" only appears when the
    // master toggle is on.
    readonly property var _bottomViews: {
        var arr = ["rings"];
        if (_showSubtaskTable) arr.push("subtasks");
        arr.push("heatmap");
        return arr;
    }

    // Effective view. Fall back to "rings" if the saved value is no
    // longer available (e.g. user disabled the subtask table).
    readonly property string _rawBottomView:
        plasmoid.configuration.worklogBottomView || "rings"
    readonly property string _bottomView:
        _bottomViews.indexOf(_rawBottomView) >= 0 ? _rawBottomView : "rings"
    readonly property bool _bottomIsRings:    _bottomView === "rings"
    readonly property bool _bottomIsSubtasks: _bottomView === "subtasks"
    readonly property bool _bottomIsHeatmap:  _bottomView === "heatmap"

    // The view actually rendered — swapped at the midpoint of the switch
    // animation (see bottomSwitchAnim). Settable (not a binding).
    property string _displayBottomView: "rings"

    function _animateBottomSwitch() {
        if (_bottomView === _displayBottomView) return;
        var oldIdx = _bottomViews.indexOf(_displayBottomView);
        var newIdx = _bottomViews.indexOf(_bottomView);
        if (oldIdx < 0) oldIdx = 0;
        if (newIdx < 0) newIdx = 0;
        bottomSwitchAnim.stop();
        bottomSwitchAnim.dir = (newIdx > oldIdx) ? 1 : -1;
        bottomSwitchAnim.start();
    }

    // Wheel cycles through _bottomViews. Clamps at the ends — no wrap.
    function _cycleBottomView(delta) {
        var idx = _bottomViews.indexOf(_bottomView);
        if (idx < 0) idx = 0;
        var next = idx + (delta > 0 ? 1 : -1);
        if (next < 0) next = 0;
        if (next >= _bottomViews.length) next = _bottomViews.length - 1;
        if (next !== idx) plasmoid.configuration.worklogBottomView = _bottomViews[next];
    }

    function _refreshCurrentBottomView() {
        if (!_showBottomPanel) return;
        if (_bottomIsRings) {
            if (_bottomJiraStore) _bottomJiraStore.fetchSprintInfo();
            sprintGauges.startFillAnimation();
        } else if (_bottomIsSubtasks) {
            subtaskTable.refresh();
        } else if (_bottomIsHeatmap) {
            monthHeatmap.refresh();
        }
    }

    function syncNow() {
        if (_showJira     && jiraStore)     jiraStore.fetchWeek(currentWeekStart);
        if (_showJira2    && jira2Store)    jira2Store.fetchWeek(currentWeekStart);
        if (_showClockify && clockifyStore) clockifyStore.fetchWeek(currentWeekStart);
        if (_showGoogleEvents && googleStore) googleStore.fetchWeek(currentWeekStart);
        _refreshCurrentBottomView();
    }

    // Jira → Clockify sync. Each Jira instance copies into its OWN mapped
    // Clockify project (jira1ClockifyProjectId / jira2ClockifyProjectId),
    // so the two never land in the wrong project and their dedup checks
    // don't cross-contaminate. Runs sequentially and reports the totals.
    function syncJiraIntoClockify() {
        if (!clockifyStore) return;
        full._setStatus(i18n("Copiando Jira → Clockify…"), false);
        _clearStatusTimer.stop();
        var billable = plasmoid.configuration.clockifyBillableDefault !== false;

        var jobs = [];
        if (jiraStore)
            jobs.push({ store: jiraStore, label: full.jira1Name,
                        project: plasmoid.configuration.jira1ClockifyProjectId || "" });
        if (full._showJira2 && jira2Store)
            jobs.push({ store: jira2Store, label: full.jira2Name,
                        project: plasmoid.configuration.jira2ClockifyProjectId || "" });

        var totCreated = 0, totSkipped = 0, totFailed = 0;
        var runJob = function(idx) {
            if (idx >= jobs.length) {
                full._setStatus(
                    i18n("Sync terminado: %1 creadas, %2 ya existían, %3 fallaron.",
                         totCreated, totSkipped, totFailed),
                    totFailed > 0);
                if (clockifyStore) clockifyStore.fetchWeek(full.currentWeekStart);
                return;
            }
            var job = jobs[idx];
            clockifyStore.syncFromJira(job.store.worklogs, job.project, billable,
                function(created, skipped, failed) {
                    totCreated += created; totSkipped += skipped; totFailed += failed;
                    runJob(idx + 1);
                });
        };
        runJob(0);
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Kirigami.Units.smallSpacing
        spacing: Kirigami.Units.smallSpacing

        // -------- Header --------
        RowLayout {
            Layout.fillWidth: true
            spacing: Kirigami.Units.smallSpacing

            Kirigami.Icon {
                source: "view-calendar-week"
                Layout.preferredWidth: 18
                Layout.preferredHeight: 18
            }
            PlasmaComponents3.Label {
                text: {
                    if (full.source === "clockify") return i18n("Clockify");
                    if (full.source === "jira-clockify") return i18n("Jira / Clockify");
                    return i18n("Jira Worklog");
                }
                font.bold: true
            }

            PlasmaComponents3.ToolButton {
                icon.name: "go-previous"
                onClicked: {
                    var d = new Date(full.currentWeekStart.getTime());
                    d.setDate(d.getDate() - 7);
                    full.currentWeekStart = d;
                    full.syncNow();
                }
            }
            PlasmaComponents3.Button {
                text: i18n("Hoy")
                onClicked: {
                    full.currentWeekStart = full._sundayOf(new Date());
                    full.syncNow();
                }
            }
            PlasmaComponents3.ToolButton {
                icon.name: "go-next"
                onClicked: {
                    var d = new Date(full.currentWeekStart.getTime());
                    d.setDate(d.getDate() + 7);
                    full.currentWeekStart = d;
                    full.syncNow();
                }
            }

            PlasmaComponents3.Label {
                Layout.fillWidth: true
                horizontalAlignment: Text.AlignHCenter
                text: full._formatWeekLabel(full.currentWeekStart)
                font.bold: true
            }

            PlasmaComponents3.Button {
                text: plasmoid.configuration.worklogViewMode === "9h" ? i18n("Modo 9h") : i18n("Modo 24h")
                onClicked: {
                    plasmoid.configuration.worklogViewMode =
                        plasmoid.configuration.worklogViewMode === "9h" ? "24h" : "9h";
                }
                PlasmaComponents3.ToolTip.text: i18n("Cambiar entre vista 09:00–18:00 y 00:00–24:00")
                PlasmaComponents3.ToolTip.visible: hovered
                PlasmaComponents3.ToolTip.delay: 500
            }
            RowLayout {
                spacing: 0

                PlasmaComponents3.ToolButton {
                    icon.name: "view-refresh"
                    enabled: (!jiraStore || !jiraStore.loading) && (!clockifyStore || !clockifyStore.loading)
                    onClicked: full.syncNow()
                    PlasmaComponents3.ToolTip.text: {
                        if (full.autoSyncSec > 0) {
                            var s = full.autoSyncSec >= 60 ? Math.floor(full.autoSyncSec / 60) + "m" : full.autoSyncSec + "s";
                            return i18n("Sincronizar ahora (Auto-sync: cada %1)", s);
                        }
                        return i18n("Sincronizar (Manual)");
                    }
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 400
                }

                PlasmaComponents3.ToolButton {
                    id: syncMenuBtn
                    icon.name: "arrow-down"
                    Layout.preferredWidth: 16
                    onClicked: syncIntervalMenu.open()
                    PlasmaComponents3.ToolTip.text: i18n("Frecuencia de sincronización automática")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 400

                    QQC2.Menu {
                        id: syncIntervalMenu
                        y: syncMenuBtn.height + 2

                        QQC2.MenuItem {
                            text: i18n("Sincronizar ahora")
                            icon.name: "view-refresh"
                            onTriggered: full.syncNow()
                        }
                        QQC2.MenuSeparator {}
                        QQC2.MenuItem {
                            text: i18n("Desactivada (solo manual)")
                            checkable: true
                            checked: full.autoSyncSec === 0
                            onTriggered: plasmoid.configuration.worklogAutoSyncInterval = 0
                        }
                        QQC2.MenuItem {
                            text: i18n("Cada 30 segundos")
                            checkable: true
                            checked: full.autoSyncSec === 30
                            onTriggered: plasmoid.configuration.worklogAutoSyncInterval = 30
                        }
                        QQC2.MenuItem {
                            text: i18n("Cada 60 segundos (1 min)")
                            checkable: true
                            checked: full.autoSyncSec === 60
                            onTriggered: plasmoid.configuration.worklogAutoSyncInterval = 60
                        }
                        QQC2.MenuItem {
                            text: i18n("Cada 2 minutos")
                            checkable: true
                            checked: full.autoSyncSec === 120
                            onTriggered: plasmoid.configuration.worklogAutoSyncInterval = 120
                        }
                        QQC2.MenuItem {
                            text: i18n("Cada 5 minutos")
                            checkable: true
                            checked: full.autoSyncSec === 300
                            onTriggered: plasmoid.configuration.worklogAutoSyncInterval = 300
                        }
                        QQC2.MenuItem {
                            text: i18n("Cada 15 minutos")
                            checkable: true
                            checked: full.autoSyncSec === 900
                            onTriggered: plasmoid.configuration.worklogAutoSyncInterval = 900
                        }
                    }
                }
            }
            PlasmaComponents3.ToolButton {
                icon.name: "dialog-information"
                onClicked: debugOverlay.visible = true
                PlasmaComponents3.ToolTip.text: i18n("Ver diagnóstico")
                PlasmaComponents3.ToolTip.visible: hovered
                PlasmaComponents3.ToolTip.delay: 500
            }
            // Google Calendar events toggle — shows/hides the red
            // background event blocks. Checkable; persists to kcfg.
            PlasmaComponents3.ToolButton {
                id: googleToggle
                icon.name: "view-calendar"
                checkable: true
                checked: full._showGoogleEvents
                onClicked: plasmoid.configuration.googleCalEnabled = !plasmoid.configuration.googleCalEnabled
                PlasmaComponents3.ToolTip.text: i18n("Mostrar / ocultar eventos de Google Calendar")
                PlasmaComponents3.ToolTip.visible: hovered
                PlasmaComponents3.ToolTip.delay: 500
            }
            // Pin button — keeps the popup open until toggled off.
            PlasmaComponents3.ToolButton {
                id: pinBtn
                icon.name: plasmoid.configuration.worklogPinned ? "window-pin" : "window-unpin"
                checkable: true
                checked: plasmoid.configuration.worklogPinned === true
                onClicked: {
                    plasmoid.configuration.worklogPinned = !plasmoid.configuration.worklogPinned;
                }
                PlasmaComponents3.ToolTip.text: plasmoid.configuration.worklogPinned
                                                ? i18n("Despinear (cerrar al perder foco)")
                                                : i18n("Pinear (mantener abierto)")
                PlasmaComponents3.ToolTip.visible: hovered
                PlasmaComponents3.ToolTip.delay: 500
            }
        }

        // Status / errors. Pure binding — never assigned imperatively;
        // transient messages go through _setStatus() which writes
        // _statusOverride + restarts the auto-clear timer. The "no
        // message" state still returns a non-breaking space so the line
        // keeps its height and the calendar below doesn't jump up/down.
        PlasmaComponents3.Label {
            id: statusLabel
            Layout.fillWidth: true
            text: {
                if (full._statusOverride.length > 0) return full._statusOverride;
                if (jiraStore && jiraStore.loading) return i18n("%1: cargando…", full.jira1Name);
                if (full._showJira2 && jira2Store && jira2Store.loading) return i18n("%1: cargando…", full.jira2Name);
                if (clockifyStore && clockifyStore.loading) return i18n("Clockify: cargando…");
                if (jiraStore && jiraStore.lastError.length > 0)
                    return i18n("%1: %2", full.jira1Name, jiraStore.lastError);
                if (full._showJira2 && jira2Store && jira2Store.lastError.length > 0)
                    return i18n("%1: %2", full.jira2Name, jira2Store.lastError);
                if (clockifyStore && clockifyStore.lastError.length > 0)
                    return i18n("Clockify: %1", clockifyStore.lastError);
                return " ";   // U+00A0 NO-BREAK SPACE: reserves vertical space.
            }
            color: {
                if (full._statusOverride.length > 0) return full._statusOverrideColor;
                if ((jiraStore && jiraStore.lastError.length > 0) ||
                    (clockifyStore && clockifyStore.lastError.length > 0)) {
                    return Kirigami.Theme.negativeTextColor;
                }
                return Kirigami.Theme.textColor;
            }
            opacity: text === " " ? 0 : 0.8
            font.pixelSize: Kirigami.Theme.smallFont.pixelSize
        }

        // -------- Calendar --------
        WorklogCalendar {
            id: cal
            Layout.fillWidth: true
            Layout.fillHeight: true
            jiraStore: full.jiraStore
            jira2Store: full.jira2Store
            clockifyStore: full.clockifyStore
            googleStore: full.googleStore
            weekStart: full.currentWeekStart
            source: full.source
            onCreateJiraRequested:         jiraEditDialog.openCreate(dayMs, startMs, endMs)
            onCreateClockifyRequested:     clockifyEditDialog.openCreate(startMs, endMs)
            onEditJiraRequested:           jiraEditDialog.openEdit(entry, 0)
            onEditJira2Requested:          jiraEditDialog.openEdit(entry, 1)
            onEditClockifyRequested:       clockifyEditDialog.openEdit(entry)
            onSendClockifyToJiraRequested: jiraEditDialog.openFromClockify(entry)
            // One handler covers cross-day move, top resize and bottom
            // resize — all three end up as a Jira/Clockify update with
            // a new (start, duration) pair.
            onMoveJiraRequested: function(entry, newStartMs, newDurationSec) {
                if (!jiraStore) return;
                // _setStatus restarts the auto-clear timer; don't stop it
                // here — the message should fade naturally after 6 s while
                // the next status (loading / done) takes over via the
                // binding fallback.
                full._setStatus(i18n("Actualizando worklog Jira…"), false);
                jiraStore.updateWorklog(
                    entry.issueKey,
                    entry.id,
                    new Date(newStartMs),
                    newDurationSec,
                    undefined   // keep existing comment
                );
            }
            onMoveJira2Requested: function(entry, newStartMs, newDurationSec) {
                if (!jira2Store) return;
                full._setStatus(i18n("Actualizando worklog %1…", full.jira2Name), false);
                jira2Store.updateWorklog(
                    entry.issueKey,
                    entry.id,
                    new Date(newStartMs),
                    newDurationSec,
                    undefined
                );
            }
            onMoveClockifyRequested: function(entry, newStartMs, newDurationSec) {
                if (!clockifyStore) return;
                full._setStatus(i18n("Actualizando entrada Clockify…"), false);
                var newStart = new Date(newStartMs);
                var newEnd   = new Date(newStartMs + newDurationSec * 1000);
                clockifyStore.updateEntry(
                    entry.id,
                    newStart, newEnd,
                    entry.description,
                    entry.projectId,
                    entry.tagIds,
                    entry.billable
                );
            }
            // Duplicate-button handlers — clone the entry verbatim
            // (same start, same duration, same comment/project/tags/etc).
            // The existing onCreateFinished Connections triggers a
            // refetch so the new block appears alongside the original.
            onDuplicateJiraRequested: function(entry) {
                if (!jiraStore) return;
                full._setStatus(i18n("Duplicando worklog Jira…"), false);
                jiraStore.createWorklog(
                    entry.issueKey,
                    new Date(entry.started),
                    entry.durationSec,
                    entry.comment || ""
                );
            }
            onDuplicateJira2Requested: function(entry) {
                if (!jira2Store) return;
                full._setStatus(i18n("Duplicando worklog %1…", full.jira2Name), false);
                jira2Store.createWorklog(
                    entry.issueKey,
                    new Date(entry.started),
                    entry.durationSec,
                    entry.comment || ""
                );
            }
            onDuplicateClockifyRequested: function(entry) {
                if (!clockifyStore) return;
                full._setStatus(i18n("Duplicando entrada Clockify…"), false);
                clockifyStore.createEntry(
                    new Date(entry.started),
                    new Date(entry.started + entry.durationSec * 1000),
                    entry.description || "",
                    entry.projectId || "",
                    entry.tagIds || [],
                    entry.billable === true
                );
            }
        }

        // Central refetch trigger. Any successful mutation (drag-move,
        // modal create/save/delete) lands here and bumps a single
        // fetchWeek. On failure we surface the error in the status line.
        Connections {
            target: jiraStore
            function onUpdateFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("Jira: no se pudo guardar — %1", err), true);
            }
            function onCreateFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("Jira: no se pudo crear — %1", err), true);
            }
            function onDeleteFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("Jira: no se pudo borrar — %1", err), true);
            }
        }
        Connections {
            target: jira2Store
            function onUpdateFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("%1: no se pudo guardar — %2", full.jira2Name, err), true);
            }
            function onCreateFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("%1: no se pudo crear — %2", full.jira2Name, err), true);
            }
            function onDeleteFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("%1: no se pudo borrar — %2", full.jira2Name, err), true);
            }
        }
        Connections {
            target: clockifyStore
            function onUpdateFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("Clockify: no se pudo guardar — %1", err), true);
            }
            function onCreateFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("Clockify: no se pudo crear — %1", err), true);
            }
            function onDeleteFinished(ok, err) {
                if (ok) full.syncNow();
                else    full._setStatus(i18n("Clockify: no se pudo borrar — %1", err), true);
            }
        }

        // -------- Bottom panel: rings ⟷ heatmap, with a vertical switch --
        // Fixed height so the vertical switch on the right never moves and
        // the heatmap (shorter than the rings) sits vertically centered.
        RowLayout {
            Layout.fillWidth: true
            visible: full._showBottomPanel
            spacing: Kirigami.Units.smallSpacing

            // Content area — both views exist; only the displayed one shows.
            // A short slide+fade plays on switch (down for heatmap, up for
            // rings), driven by full._displayBottomView swapping mid-anim.
            Item {
                id: bottomContent
                Layout.fillWidth: true
                Layout.preferredHeight: 200
                clip: true
                transform: Translate { id: bottomSlide }

                SprintGauges {
                    id: sprintGauges
                    anchors.centerIn: parent
                    width: parent.width
                    visible: full._displayBottomView === "rings"
                    jiraStore: full._bottomJiraStore
                    instanceName: full._showJira2 ? full._bottomJiraName : ""
                    instanceColor: full._showJira2 ? full._bottomJiraColor : Kirigami.Theme.highlightColor
                }
                SubtaskTable {
                    id: subtaskTable
                    anchors.fill: parent
                    visible: full._displayBottomView === "subtasks"
                    jiraStore: full._bottomJiraStore
                    onSubtaskActivated: function(subtask) {
                        subtaskDetailDialog.openFor(subtask);
                    }
                    onOpenInJiraRequested: function(issueKey) {
                        if (full._bottomJiraStore) {
                            var url = full._bottomJiraStore.issueWebUrl(issueKey);
                            if (url.length > 0) Qt.openUrlExternally(url);
                        }
                    }
                    onTransitionRequested: function(subtask, transitionId) {
                        if (!full._bottomJiraStore) return;
                        full._setStatus(i18n("Cambiando estado de %1…", subtask.key), false);
                        full._bottomJiraStore.transitionIssue(subtask.key, transitionId, function(ok, err) {
                            if (ok) {
                                full._setStatus(i18n("Estado de %1 actualizado.", subtask.key), false);
                                subtaskTable.refresh();
                            } else {
                                full._setStatus(i18n("No se pudo cambiar el estado: %1", err), true);
                            }
                        });
                    }
                }
                MonthHeatmap {
                    id: monthHeatmap
                    anchors.centerIn: parent
                    width: parent.width
                    visible: full._displayBottomView === "heatmap"
                    clockifyStore: full.clockifyStore
                    jiraStore: full._bottomJiraStore
                    // Clicking a day cell jumps the calendar to that day's week.
                    onDaySelected: function(date) {
                        full.currentWeekStart = full._sundayOf(date);
                        full.syncNow();
                    }
                }

                // Wheel over the bottom panel cycles the view: down moves
                // toward the heatmap end, up toward the rings end. Clamps
                // at the ends. WheelHandler doesn't consume clicks, so
                // heatmap cell clicks / ring / table interaction still
                // work.
                WheelHandler {
                    acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
                    onWheel: function(event) {
                        if (event.angleDelta.y === 0) return;
                        full._cycleBottomView(event.angleDelta.y < 0 ? +1 : -1);
                    }
                }
            }

            // Vertical switch: Jira 1 / Jira 2 switcher (if 2nd Jira is enabled) +
            // up to three stacked icon buttons (rings / subtasks / heatmap),
            // pinned to the vertical center of the fixed-height panel.
            ColumnLayout {
                Layout.alignment: Qt.AlignVCenter
                spacing: 2

                // Jira 1 / Jira 2 selector
                ColumnLayout {
                    visible: full._showJira2
                    spacing: 1
                    Layout.alignment: Qt.AlignHCenter

                    PlasmaComponents3.ToolButton {
                        text: (full.jira1Name.length <= 4) ? full.jira1Name : full.jira1Name.substring(0, 3)
                        checkable: true
                        checked: full.bottomJiraInstance === 1
                        onClicked: plasmoid.configuration.worklogBottomJiraInstance = 1
                        PlasmaComponents3.ToolTip.text: i18n("Panel inferior: %1", full.jira1Name)
                        PlasmaComponents3.ToolTip.visible: hovered
                        PlasmaComponents3.ToolTip.delay: 400
                    }
                    PlasmaComponents3.ToolButton {
                        text: (full.jira2Name.length <= 4) ? full.jira2Name : full.jira2Name.substring(0, 3)
                        checkable: true
                        checked: full.bottomJiraInstance === 2
                        onClicked: plasmoid.configuration.worklogBottomJiraInstance = 2
                        PlasmaComponents3.ToolTip.text: i18n("Panel inferior: %1", full.jira2Name)
                        PlasmaComponents3.ToolTip.visible: hovered
                        PlasmaComponents3.ToolTip.delay: 400
                    }
                    Rectangle {
                        Layout.preferredWidth: 24
                        Layout.preferredHeight: 1
                        Layout.alignment: Qt.AlignHCenter
                        Layout.topMargin: 2
                        Layout.bottomMargin: 2
                        color: Qt.rgba(1, 1, 1, 0.15)
                    }
                }

                // Buttons only set the config; the onWorklogBottomViewChanged
                // Connections handles the animation + refresh of the new view.
                PlasmaComponents3.ToolButton {
                    icon.name: "office-chart-ring"
                    checkable: true
                    checked: full._bottomIsRings
                    onClicked: plasmoid.configuration.worklogBottomView = "rings"
                    PlasmaComponents3.ToolTip.text: i18n("Ver anillos (Sprint / Horas)")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 500
                }
                PlasmaComponents3.ToolButton {
                    icon.name: "view-list-details"
                    checkable: true
                    checked: full._bottomIsSubtasks
                    visible: full._showSubtaskTable
                    onClicked: plasmoid.configuration.worklogBottomView = "subtasks"
                    PlasmaComponents3.ToolTip.text: i18n("Ver tabla de subtareas")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 500
                }
                PlasmaComponents3.ToolButton {
                    icon.name: "view-calendar-month"
                    checkable: true
                    checked: full._bottomIsHeatmap
                    onClicked: plasmoid.configuration.worklogBottomView = "heatmap"
                    PlasmaComponents3.ToolTip.text: i18n("Ver heatmap mensual")
                    PlasmaComponents3.ToolTip.visible: hovered
                    PlasmaComponents3.ToolTip.delay: 500
                }
            }
        }

        // Switch transition: phase 1 fades the current view out in the
        // direction of travel (positive dir → down, negative → up), swaps
        // the displayed view at opacity 0, then fades the new one in from
        // the opposite side. `dir` is set by _animateBottomSwitch() based
        // on the relative position of the source / target in _bottomViews,
        // so cycling rings → subtasks slides down and subtasks → rings
        // slides up, regardless of how many views are enabled.
        SequentialAnimation {
            id: bottomSwitchAnim
            property real dir: 1
            ParallelAnimation {
                NumberAnimation { target: bottomContent; property: "opacity"; to: 0; duration: 130; easing.type: Easing.InQuad }
                NumberAnimation { target: bottomSlide; property: "y"; to: bottomSwitchAnim.dir * 26; duration: 130; easing.type: Easing.InQuad }
            }
            PropertyAction { target: full; property: "_displayBottomView"; value: full._bottomView }
            PropertyAction { target: bottomSlide; property: "y"; value: -bottomSwitchAnim.dir * 26 }
            ParallelAnimation {
                NumberAnimation { target: bottomContent; property: "opacity"; to: 1; duration: 160; easing.type: Easing.OutQuad }
                NumberAnimation { target: bottomSlide; property: "y"; to: 0; duration: 160; easing.type: Easing.OutQuad }
            }
        }

        // -------- Footer --------
        RowLayout {
            Layout.fillWidth: true
            PlasmaComponents3.Label {
                id: footerTotalsLabel
                Layout.fillWidth: true
                text: {
                    var parts = [];
                    if (full._showJira && jiraStore) {
                        var jt = 0;
                        for (var i = 0; i < jiraStore.worklogs.length; i++) jt += jiraStore.worklogs[i].durationSec;
                        parts.push(i18n("%1: %2h %3m", full.jira1Name, Math.floor(jt/3600), Math.floor((jt%3600)/60)));
                    }
                    if (full._showJira2 && jira2Store) {
                        var j2t = 0;
                        for (var k = 0; k < jira2Store.worklogs.length; k++) j2t += jira2Store.worklogs[k].durationSec;
                        parts.push(i18n("%1: %2h %3m", full.jira2Name, Math.floor(j2t/3600), Math.floor((j2t%3600)/60)));
                    }
                    if (full._showClockify && clockifyStore) {
                        var ct = 0;
                        for (var j = 0; j < clockifyStore.entries.length; j++) ct += clockifyStore.entries[j].durationSec;
                        parts.push(i18n("Clockify: %1h %2m", Math.floor(ct/3600), Math.floor((ct%3600)/60)));
                    }
                    return parts.join("  ·  ");
                }
                opacity: 0.8
                font.pixelSize: Kirigami.Theme.smallFont.pixelSize

                MouseArea {
                    id: footerTotalsHover
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    PlasmaComponents3.ToolTip.text: (full._vJira, full._vJira2, full._vClockify, full._getWeeklyBreakdownText())
                    PlasmaComponents3.ToolTip.visible: containsMouse
                    PlasmaComponents3.ToolTip.delay: 300
                }
            }

            // Combined-mode-only: copy Jira worklogs into Clockify entries.
            // The destination project per Jira instance is configured in
            // Configurar → Clockify (no inline picker anymore).
            PlasmaComponents3.Button {
                visible: full._isCombined
                text: i18n("Jira → Clockify")
                icon.name: "edit-copy"
                onClicked: full.syncJiraIntoClockify()
                PlasmaComponents3.ToolTip.text: i18n("Crea una entrada Clockify por cada worklog de Jira que " +
                                                     "aún no tenga réplica. Cada Jira usa el proyecto Clockify " +
                                                     "que le asignaste en Configurar → Clockify.")
                PlasmaComponents3.ToolTip.visible: hovered
                PlasmaComponents3.ToolTip.delay: 500
            }

            // Mode hamburger — uses a Popup with RadioButtons (real circles)
            // and a ButtonGroup so the selection is always exclusive and
            // can't be cleared by clicking the active one.
            PlasmaComponents3.ToolButton {
                id: modeBtn
                icon.name: "application-menu"
                onClicked: modePopup.open()
                PlasmaComponents3.ToolTip.text: i18n("Cambiar fuente de worklog")
                PlasmaComponents3.ToolTip.visible: hovered
                PlasmaComponents3.ToolTip.delay: 500

                QQC2.Popup {
                    id: modePopup
                    parent: modeBtn
                    y: -implicitHeight - 4
                    padding: 10
                    modal: true
                    focus: true
                    closePolicy: QQC2.Popup.CloseOnEscape | QQC2.Popup.CloseOnPressOutsideParent

                    QQC2.ButtonGroup { id: sourceGroup }

                    contentItem: ColumnLayout {
                        spacing: 4
                        QQC2.RadioButton {
                            QQC2.ButtonGroup.group: sourceGroup
                            text: i18n("Jira")
                            checked: full.source === "jira"
                            onClicked: if (checked && full.source !== "jira") {
                                plasmoid.configuration.worklogSource = "jira";
                                full.syncNow();
                                modePopup.close();
                            }
                        }
                        QQC2.RadioButton {
                            QQC2.ButtonGroup.group: sourceGroup
                            text: i18n("Jira / Clockify")
                            checked: full.source === "jira-clockify"
                            onClicked: if (checked && full.source !== "jira-clockify") {
                                plasmoid.configuration.worklogSource = "jira-clockify";
                                full.syncNow();
                                modePopup.close();
                            }
                        }
                        QQC2.RadioButton {
                            QQC2.ButtonGroup.group: sourceGroup
                            text: i18n("Clockify")
                            checked: full.source === "clockify"
                            onClicked: if (checked && full.source !== "clockify") {
                                plasmoid.configuration.worklogSource = "clockify";
                                full.syncNow();
                                modePopup.close();
                            }
                        }
                    }
                }
            }

            PlasmaComponents3.ToolButton {
                icon.name: "configure"
                text: i18n("Configurar…")
                onClicked: {
                    var a = Plasmoid.internalAction("configure");
                    if (a) a.trigger();
                }
            }
        }
    }

    // -------- Modals --------
    // Refetch is driven by the store-level Connections above (which cover
    // both modal saves and drag-to-move) so we don't double-fire it.
    WorklogEditDialog {
        id: jiraEditDialog
        store: full.jiraStore
        store2: full.jira2Store
        store2Enabled: full._showJira2
        anchors.fill: parent
    }
    ClockifyEditDialog {
        id: clockifyEditDialog
        store: full.clockifyStore
        anchors.fill: parent
        onSendToJiraRequested: function(entry) {
            jiraEditDialog.openFromClockify(entry);
        }
    }
    SubtaskDetailDialog {
        id: subtaskDetailDialog
        store: full.jiraStore
        anchors.fill: parent
    }

    // -------- Debug overlay --------
    Item {
        id: debugOverlay
        anchors.fill: parent
        visible: false
        z: 900

        Rectangle {
            anchors.fill: parent
            color: "#000000"
            opacity: 0.5
            MouseArea { anchors.fill: parent; onClicked: debugOverlay.visible = false }
        }

        Rectangle {
            anchors.centerIn: parent
            width: Math.max(400, parent.width - 16)
            height: Math.max(300, parent.height - 30)
            color: Kirigami.Theme.backgroundColor
            border.color: Kirigami.Theme.textColor
            border.width: 1
            radius: 4

            MouseArea { anchors.fill: parent }

            ColumnLayout {
                anchors.fill: parent
                anchors.margins: 8
                spacing: Kirigami.Units.smallSpacing

                RowLayout {
                    Layout.fillWidth: true
                    PlasmaComponents3.Label {
                        Layout.fillWidth: true
                        text: i18n("Diagnóstico (Jira + Clockify)")
                        font.bold: true
                    }
                    PlasmaComponents3.ToolButton {
                        icon.name: "edit-clear-all"
                        text: i18n("Limpiar")
                        onClicked: {
                            if (jiraStore && jiraStore.hasDebugLog) jiraStore.clearDebugLog();
                            if (jira2Store && jira2Store.hasDebugLog) jira2Store.clearDebugLog();
                            if (clockifyStore && clockifyStore.hasDebugLog) clockifyStore.clearDebugLog();
                            if (googleStore && googleStore.hasDebugLog) googleStore.clearDebugLog();
                        }
                    }
                    PlasmaComponents3.ToolButton {
                        icon.name: "window-close"
                        onClicked: debugOverlay.visible = false
                    }
                }

                QQC2.ScrollView {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    clip: true
                    QQC2.TextArea {
                        id: logArea
                        readOnly: true
                        selectByMouse: true
                        wrapMode: TextEdit.WrapAnywhere
                        font.family: "monospace"
                        font.pixelSize: 11
                        text: {
                            var j = (jiraStore && jiraStore.hasDebugLog) ? jiraStore.lastDebugLog : "";
                            var j2 = (jira2Store && jira2Store.hasDebugLog) ? jira2Store.lastDebugLog : "";
                            var c = (clockifyStore && clockifyStore.hasDebugLog) ? clockifyStore.lastDebugLog : "";
                            var g = (googleStore && googleStore.hasDebugLog) ? googleStore.lastDebugLog : "";
                            var _ = (full._vJira, full._vJira2, full._vClockify, full._vGoogle);
                            if (!j && !j2 && !c && !g) return i18n("Sin datos. Pulsá ↻ para sincronizar.");
                            return "---- JIRA 1 ----\n" + (j || "(vacío)") +
                                   "\n\n---- JIRA 2 ----\n" + (j2 || "(vacío)") +
                                   "\n\n---- CLOCKIFY ----\n" + (c || "(vacío)") +
                                   "\n\n---- GOOGLE ----\n" + (g || "(vacío)");
                        }
                    }
                }
            }
        }
    }

    Component.onCompleted: {
        // Start with the displayed view matching the saved one (no anim).
        _displayBottomView = _bottomView;
        if (jiraStore && jiraStore.lastFetchedAt === 0 && _showJira) jiraStore.fetchWeek(currentWeekStart);
        if (jira2Store && jira2Store.lastFetchedAt === 0 && _showJira2) jira2Store.fetchWeek(currentWeekStart);
        if (clockifyStore && clockifyStore.lastFetchedAt === 0 && _showClockify) clockifyStore.fetchWeek(currentWeekStart);
        if (googleStore && googleStore.lastFetchedAt === 0 && _showGoogleEvents) googleStore.fetchWeek(currentWeekStart);
        full._refreshCurrentBottomView();
    }

    // Fetch (or clear-and-fetch) Google events when the toggle flips on,
    // and refetch when the chosen calendar changes while enabled.
    Connections {
        target: plasmoid.configuration
        function onGoogleCalEnabledChanged() {
            if (full._showGoogleEvents && googleStore) googleStore.fetchWeek(full.currentWeekStart);
        }
        function onGoogleCalendarIdChanged() {
            if (full._showGoogleEvents && googleStore) googleStore.fetchWeek(full.currentWeekStart);
        }
        // The multi-calendar list changed — refetch (a color-only change
        // re-renders live via the color map, no fetch needed).
        function onGoogleCalendarIdsChanged() {
            if (full._showGoogleEvents && googleStore) googleStore.fetchWeek(full.currentWeekStart);
        }
        // Second Jira toggled on / credentials changed → fetch its week.
        function onJira2EnabledChanged() {
            if (full._showJira2 && jira2Store) jira2Store.fetchWeek(full.currentWeekStart);
        }
        function onJira2SiteChanged()  { if (full._showJira2 && jira2Store) jira2Store.fetchWeek(full.currentWeekStart); }
        function onJira2TokenChanged() { if (full._showJira2 && jira2Store) jira2Store.fetchWeek(full.currentWeekStart); }
    }

    // Animate the bottom-panel switch whenever the view changes (from the
    // vertical switch buttons, the mouse wheel, or the config dialog) and
    // refresh the newly-shown view.
    Connections {
        target: plasmoid.configuration
        function onWorklogBottomViewChanged() {
            full._animateBottomSwitch();
            full._refreshCurrentBottomView();
        }
        function onWorklogBottomJiraInstanceChanged() {
            full._refreshCurrentBottomView();
        }
        function onWorklogShowSubtaskTableChanged() {
            // If the user disables the subtask table while it's the
            // visible view, fall back to rings.
            if (!full._showSubtaskTable && full._rawBottomView === "subtasks") {
                plasmoid.configuration.worklogBottomView = "rings";
            }
        }
        function onWorklogSubtaskJqlChanged() {
            if (full._showBottomPanel && full._bottomIsSubtasks)
                subtaskTable.refresh();
        }
        function onJira2SubtaskJqlChanged() {
            if (full._showBottomPanel && full._bottomIsSubtasks)
                subtaskTable.refresh();
        }
        function onWorklogSubtaskShowParentChanged() {
            // Pure layout change; the table re-binds via the property.
        }
    }

    // Re-trigger fill / bottom-view refresh every time the popup re-opens.
    // Plasma 6: expandedChanged vive en PlasmoidItem, no en el singleton
    // plasmoid; visible del fullRepresentation alcanza.
    onVisibleChanged: {
        if (!visible)
            return;
        full._refreshCurrentBottomView();
    }

    // Refetch sprint info when the user toggles experimental Sprint config
    // — strategy / field / board / remaining mode — so the gauges update
    // without a manual sync click.
    Connections {
        target: plasmoid.configuration
        function _refetchRings() {
            if (full._showBottomPanel && full._bottomIsRings && full._bottomJiraStore)
                full._bottomJiraStore.fetchSprintInfo();
        }
        function onWorklogSprintStrategyChanged() { _refetchRings(); }
        function onWorklogSprintFieldChanged()    { _refetchRings(); }
        function onWorklogSprintBoardIdChanged()  { _refetchRings(); }
        function onWorklogRemainingModeChanged()  { _refetchRings(); }
    }
}
