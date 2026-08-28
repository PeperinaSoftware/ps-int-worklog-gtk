/*
 * CompactRepresentation.qml - panel icon. Click opens the calendar popup.
 */

import QtQuick
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.plasmoid

MouseArea {
    id: compact

    // Pass the PlasmoidItem from main.qml (Plasma 6: expanded lives there).
    property PlasmoidItem plasmoidItem

    Layout.minimumWidth: Kirigami.Units.iconSizes.small
    Layout.minimumHeight: Kirigami.Units.iconSizes.small
    Layout.preferredWidth: Kirigami.Units.iconSizes.medium
    Layout.preferredHeight: Kirigami.Units.iconSizes.medium

    hoverEnabled: true
    acceptedButtons: Qt.LeftButton

    property bool wasExpanded: false

    onPressed: wasExpanded = plasmoidItem ? plasmoidItem.expanded : false
    onClicked: {
        if (!plasmoidItem)
            return;
        plasmoidItem.expanded = !wasExpanded;
    }

    Kirigami.Icon {
        anchors.fill: parent
        source: "view-calendar-week"
        active: compact.containsMouse
    }
}
