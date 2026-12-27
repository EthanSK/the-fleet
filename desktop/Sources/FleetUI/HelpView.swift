// Getting started, in the app. Commands are shown for copying; the app never runs them.

import SwiftUI

public struct FleetHelpView: View {
    public init() {}

    public var body: some View {
        FleetScroll {
            VStack(alignment: .leading, spacing: 26) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("The Fleet").font(.nameplate(28, weight: .bold))
                    Text("Shares your other computers between apps and agents. Each computer is a ship in your fleet. See which ships are free, run saved test and build profiles on them, and keep a receipt for every run.")
                        .foregroundStyle(.secondary)
                }

                HelpSection(title: "This Mac") {
                    Text("If the sidebar says Connected, skip this step. Otherwise, install Node.js 22.18 or later and Python 3. SSH comes with macOS.")
                    HStack {
                        Link("Node.js", destination: SetupGuide.node)
                        Link("Python 3", destination: SetupGuide.python)
                        Link("Setup guide", destination: SetupGuide.start)
                    }
                    Text("Choose Check again, then Install and start. If the command is installed already, choose Start The Fleet instead. Use Settings → Locations for custom paths.")
                    Text("The app installs the command in ~/.local/bin. To use it in this Terminal window, run:")
                    CommandBlock(command: "export PATH=\"$HOME/.local/bin:$PATH\"\nthe-fleet --version")
                }

                HelpSection(title: "The other computer") {
                    Text("Use a Mac or Linux computer with SSH enabled, Bash, Python 3, tar and the tools your project needs. The Fleet app only runs on this Mac.")
                    PairingGuide()
                }

                HelpSection(title: "Add a ship on this Mac") {
                    Text("Choose Add ship and select the pairing. Look for Reached and check the computer name before saving. Give the ship a short name. Each computer needs just one entry.")
                    Text("In Terminal, replace desk with your ship’s name. Look for “Doctor found no blocking problems.” This check doesn’t run a job.")
                    CommandBlock(command: "the-fleet doctor --machine desk")
                    Link("Troubleshooting", destination: SetupGuide.troubleshooting)
                }

                HelpSection(title: "Run a Profile") {
                    Text("A profile is a project's saved test, build or check: the files to send, the command, a time limit and how to tell it passed. From the project folder, register its the-fleet.json.")
                    CommandBlock(command: "the-fleet register the-fleet.json --source .")
                    Link("Try your first job", destination: SetupGuide.run)
                    Text("Run one from Projects. It sends files as they are on disk, nothing needs committing, and it keeps running if you quit this app. Cancel it from Work. A run that started never moves to another ship, and nothing falls back to this Mac.")
                }

                HelpSection(title: "Use Your Own SSH") {
                    Text("An agent can reserve a ship and use its own SSH. Others see the reservation until it's released. Expiry keeps ownership, because The Fleet can't tell the work stopped.")
                    CommandBlock(command: "the-fleet reserve --owner my-agent --label \"Focused tests\"")
                    CommandBlock(command: "the-fleet release --id RESERVATION_ID --token RESERVATION_TOKEN")
                }

                HelpSection(title: "What Stays on This Mac") {
                    Text("Tests needing physical devices, a real microphone or camera, live desktop state or real accounts run on the computer that owns them. Ships are other computers; this app never runs jobs itself.")
                }
            }
            .padding(32)
            .frame(maxWidth: 680, alignment: .leading)
        }
        .windowZoom(minWidth: 380, minHeight: 380)
        .frame(minWidth: 520, minHeight: 480)
        .textSelection(.enabled)
    }
}

struct HelpSection<Content: View>: View {
    let title: String
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.nameplate(15))
            content.fixedSize(horizontal: false, vertical: true)
        }
    }
}
