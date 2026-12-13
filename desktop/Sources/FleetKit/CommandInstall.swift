// First-run installation of the shared command included in the signed app.
// The service outlives app updates, so it must never load files from a moving
// .app bundle. Publish one complete copy through a new link only. — GPT-6.3 Astra

import Foundation

public enum CommandInstall {
    public static var bundled: URL? {
        Bundle.main.url(forResource: "FleetCommand", withExtension: nil)
    }

    public static func isComplete(_ source: URL) -> Bool {
        let script = source.appendingPathComponent("bin/the-fleet.js").path
        return FleetDiscovery.fleetScript(at: script) != nil &&
            ["bin/service-lock.py", "src/service/client.ts", "remote/supervisor.sh"].allSatisfy {
                FileManager.default.isReadableFile(atPath: source.appendingPathComponent($0).path)
            }
    }

    /// Only the explicit install action writes files. A concurrent install,
    /// broken link or unrelated command must win over our copy. — GPT-6.3 Astra
    public static func install(from source: URL, userHome: String) throws {
        guard isComplete(source) else { throw Failure.incomplete }
        let fm = FileManager.default
        let local = URL(fileURLWithPath: userHome).appendingPathComponent(".local")
        let bin = local.appendingPathComponent("bin")
        let command = bin.appendingPathComponent("the-fleet")
        let copies = local.appendingPathComponent("share/the-fleet/desktop")
        try fm.createDirectory(at: bin, withIntermediateDirectories: true)
        try fm.createDirectory(at: copies, withIntermediateDirectories: true)
        let copy = copies.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at: copy, withIntermediateDirectories: false)
        do {
            let package = copy.appendingPathComponent("the-fleet")
            try fm.copyItem(at: source, to: package)
            let script = package.appendingPathComponent("bin/the-fleet.js")
            try fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: script.path)
            do {
                try fm.createSymbolicLink(at: command, withDestinationURL: script)
            } catch CocoaError.fileWriteFileExists {
                throw Failure.occupied
            }
        } catch {
            try? fm.removeItem(at: copy)
            throw error
        }
    }

    enum Failure: LocalizedError {
        case occupied, incomplete

        var errorDescription: String? {
            switch self {
            case .occupied: return "~/.local/bin/the-fleet already exists. Check the link or choose the installed command in Settings → Locations."
            case .incomplete: return "The bundled command is incomplete. Download The Fleet again."
            }
        }
    }
}
