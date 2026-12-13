// Setup is driven by the current installation and Agent Bridge inventory.
// Never keep a second list of paired computers or a "finished" flag. — GPT-6.3 Astra

import SwiftUI
import FleetKit

enum SetupGuide {
    static let start = URL(string: "https://ethansk.github.io/the-fleet/#setup")!
    static let bridge = URL(string: "https://ethansk.github.io/the-fleet/#pair")!
    static let run = URL(string: "https://ethansk.github.io/the-fleet/#run")!
    static let troubleshooting = URL(string: "https://github.com/EthanSK/the-fleet#troubleshooting")!
    static let node = URL(string: "https://nodejs.org/en/download")!
    static let python = URL(string: "https://www.python.org/downloads/macos/")!
}

struct MacSetup: View {
    let store: FleetStore
    var bundledCommand: URL? = CommandInstall.bundled

    var body: some View {
        let tools = store.locations
        VStack(alignment: .leading, spacing: 16) {
            Label("Set up this Mac", systemImage: "laptopcomputer").font(.nameplate(25, weight: .bold))
            Text("Send builds and tests to another Mac or Linux computer. Each computer you add is a ship.")
                .foregroundStyle(.secondary)
            VStack(alignment: .leading, spacing: 14) {
                tool("Node.js", found: tools.hasNode, link: SetupGuide.node)
                tool("Python 3", found: tools.hasPython, link: SetupGuide.python)
                tool("SSH", found: tools.hasSSH)
                Divider()
                if tools.hasCommand {
                    Label("The Fleet command found", systemImage: "checkmark.circle").foregroundStyle(FleetPalette.cleared)
                } else if !store.preferences.scriptPath.isEmpty || tools.launchAgent != nil {
                    Text("Check the command path in Settings → Locations. If the login service moved, update its path too.")
                } else if let bundledCommand {
                    Text("Install the included command for your account and start the shared service. No Git or npm needed.")
                    Text("~/.local/bin/the-fleet").font(.data(12)).textSelection(.enabled)
                    Button("Install and start") { Task { await store.installAndStart(from: bundledCommand) } }
                        .buttonStyle(.borderedProminent).controlSize(.large)
                        .disabled(!tools.hasNode || !tools.hasPython || !tools.hasSSH || store.isStartingService)
                } else {
                    Link("Install the command from source", destination: SetupGuide.start)
                }
            }
            .padding(18).faceplate()
            Text("Use Node.js 22.18 or later. Install missing tools, then choose Check again. For a custom Node or command path, open Settings → Locations.")
                .font(.callout).foregroundStyle(.secondary)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private func tool(_ name: String, found: Bool, link: URL? = nil) -> some View {
        HStack {
            Label(name, systemImage: found ? "checkmark.circle.fill" : "exclamationmark.circle")
                .foregroundStyle(found ? FleetPalette.cleared : FleetPalette.hold)
            Spacer()
            if !found, let link {
                Link("Download", destination: link).accessibilityLabel("Download \(name)")
            } else if found {
                Text("Found").font(.callout).foregroundStyle(.secondary)
            } else {
                Link("Setup guide", destination: SetupGuide.start)
            }
        }
    }
}

struct PairingGuide: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Pair with Agent Bridge", systemImage: "link").font(.nameplate(19, weight: .bold))
            Text("Already paired? Skip to the connection check, then reload the list.")
            Link("Install Agent Bridge on both computers", destination: SetupGuide.bridge)
            Text("On both computers").font(.headline)
            Text("In Terminal, run this once on each computer. Keep both setup screens open.")
            CommandBlock(command: "agent-bridge setup")
            Text("Exchange the pairing commands").font(.headline)
            Text("Run the ship’s pairing command on this Mac. Run this Mac’s pairing command on the ship. Each allows the other computer to sign in over SSH. Only pair computers you trust.")
            Text("Check from this Mac").font(.headline)
            Text("Use the ship’s name from the list instead of MyShip. Check that the hostname matches the other computer.")
            CommandBlock(command: "agent-bridge list\nagent-bridge run MyShip hostname")
            Link("Connection help and Tailscale", destination: SetupGuide.troubleshooting)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}
