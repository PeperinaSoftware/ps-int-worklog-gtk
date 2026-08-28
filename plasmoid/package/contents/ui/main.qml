/*
 * main.qml - root for the Jira Worklog Calendar plasmoid (Plasma 6).
 *
 * Uses Plasma's default compact representation (Plasmoid.icon). Left-click
 * toggles expanded → CompactApplet shows fullRepresentation in a popup.
 */

import QtQuick
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.plasmoid
import org.kde.plasma.core as PlasmaCore

PlasmoidItem {
    id: root

    Plasmoid.icon: "view-calendar-week"
    Plasmoid.status: PlasmaCore.Types.ActiveStatus

    switchWidth: Kirigami.Units.gridUnit * 14
    switchHeight: Kirigami.Units.gridUnit * 10

    activationTogglesExpanded: true

    // Cargar el popup ya (si falla, se ve en el journal al agregar el widget).
    preloadFullRepresentation: true

    // false: evita que el popup se cierre al instante si Wayland no activa la ventana.
    hideOnWindowDeactivate: false

    readonly property bool pinned: plasmoid.configuration.worklogPinned === true

    readonly property string source: plasmoid.configuration.worklogSource || "jira"

    toolTipMainText: {
        if (root.source === "clockify")
            return i18n("Clockify Worklog");
        if (root.source === "jira-clockify")
            return i18n("Jira / Clockify Worklog");
        return i18n("Jira Worklog Calendar");
    }
    toolTipSubText: {
        var parts = [];
        if ((root.source === "jira" || root.source === "jira-clockify") && _jira) {
            if (_jira.loading)
                parts.push(i18n("Jira: cargando…"));
            else if (_jira.lastError)
                parts.push(i18n("Jira: %1", _jira.lastError));
            else
                parts.push(i18np("%1 worklog Jira", "%1 worklogs Jira", _jira.totalCount()));
        }
        if ((root.source === "clockify" || root.source === "jira-clockify") && _clockify) {
            if (_clockify.loading)
                parts.push(i18n("Clockify: cargando…"));
            else if (_clockify.lastError)
                parts.push(i18n("Clockify: %1", _clockify.lastError));
            else
                parts.push(i18np("%1 entry Clockify", "%1 entries Clockify", _clockify.totalCount()));
        }
        return parts.join("  ·  ");
    }

    fullRepresentation: FullRepresentation {
        jiraStore: _jira
        jira2Store: _jira2
        clockifyStore: _clockify
        googleStore: _google
        Layout.minimumWidth: Math.max(600, plasmoid.configuration.worklogPopupWidth || 1100)
        Layout.minimumHeight: Math.max(400, plasmoid.configuration.worklogPopupHeight || 750)
        Layout.preferredWidth: Math.max(600, plasmoid.configuration.worklogPopupWidth || 1100)
        Layout.preferredHeight: Math.max(400, plasmoid.configuration.worklogPopupHeight || 750)
    }

    JiraWorklogStore {
        id: _jira
        plasmoidApi: plasmoid
        instanceId: 1
    }
    JiraWorklogStore {
        id: _jira2
        plasmoidApi: plasmoid
        instanceId: 2
        siteKey: "jira2Site"
        emailKey: "jira2Email"
        tokenKey: "jira2Token"
    }
    ClockifyStore {
        id: _clockify
        plasmoidApi: plasmoid
    }
    GoogleCalendarStore {
        id: _google
        plasmoidApi: plasmoid
    }

    Component.onCompleted: {
        _jira.plasmoidApi = plasmoid;
        _jira2.plasmoidApi = plasmoid;
        _clockify.plasmoidApi = plasmoid;
        _google.plasmoidApi = plasmoid;
        _jira.init();
        _jira2.init();
        _clockify.init();
        _google.init();
    }

    onExpandedChanged: {
        console.warn("[jiraworklog] expanded=", expanded,
                     "fullRep=", fullRepresentationItem);
    }
}
