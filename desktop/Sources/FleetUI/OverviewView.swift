// The fleet at a glance: one faceplate per worker and the work running now.

import SwiftUI
import FleetKit

struct OverviewView: View {
    @Bindable var store: FleetStore

    var body: some View {
        let workers = store.workers
        VStack(spacing: 0) {
            header(workers)
                .foregroundStyle(Color(red: 1, green: 0.94, blue: 0.79))
                .padding(.leading, 26)
                .padding(.trailing, 120)
                .frame(maxWidth: .infinity, minHeight: 104, alignment: .leading)
            shipsAndWork(workers)
        }
        .background {
            ChartWater()
                .overlay(alignment: .top) { FleetHorizon() }
                .ignoresSafeArea(.container, edges: .top)
        }
        .navigationTitle("Overview")
        // Let the ocean reach the window edge. Setting a toolbar colour scheme
        // here brings back an opaque strip in the app's WindowGroup.
        .toolbar(removing: overviewTitle)
        .toolbarBackground(.hidden, for: .windowToolbar)
        .toolbar {
            ToolbarItem { Spacer() }
            ToolbarItemGroup {
                RefreshButton(store: store, labelColor: FleetPalette.gold)
                Button {
                    store.sheet = .addWorker
                } label: {
                    Label("Add ship", systemImage: "plus")
                        .foregroundStyle(FleetPalette.gold)
                }
                .help("Add a paired computer as a ship")
                .disabled(store.serviceNeedsUpdate)
            }
        }
    }

    private var overviewTitle: ToolbarDefaultItemKind? {
        if #available(macOS 15, *) { return .title }
        return nil
    }

    private func shipsAndWork(_ workers: [WorkerItem]) -> some View {
        FleetScroll(showsChart: false) {
            VStack(alignment: .leading, spacing: 14) {
                if workers.isEmpty {
                    if store.configuration == nil && store.configurationError == nil && !store.serviceNeedsUpdate {
                        ProgressView().frame(maxWidth: .infinity, minHeight: 200)
                    } else {
                        NoWorkersView(store: store)
                    }
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 300, maximum: 560), spacing: 16, alignment: .top)], alignment: .leading, spacing: 16) {
                        ForEach(workers) { worker in
                            DeviceCardButton(store: store, worker: worker)
                        }
                    }
                }
                if !store.runningWork.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Eyebrow("Running now")
                        VStack(spacing: 8) {
                            ForEach(store.runningWork) { operation in
                                NavigationLink(value: FleetRoute.operation(operation.id)) {
                                    OperationStrip(store: store, operation: operation)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 6)
                                        .faceplate(cornerRadius: 10)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                if let error = store.stateError {
                    NoticeLine(text: "Couldn't check the ships: \(error)", symbol: "exclamationmark.triangle.fill", tint: FleetPalette.stop)
                }
                if let error = store.configurationError {
                    NoticeLine(text: "Couldn't read ship settings: \(error)", symbol: "exclamationmark.triangle.fill", tint: FleetPalette.stop)
                }
            }
            .padding(.top, 10)
            .padding([.horizontal, .bottom], 18)
            .frame(maxWidth: 1240, alignment: .leading)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder private func header(_ workers: [WorkerItem]) -> some View {
        // A worker can be running a job and still have shared capacity. The
        // coordinator owns admission; the card's activity label is separate.
        let available = workers.filter { $0.observation?.available == true }.count
        let running = workers.filter { $0.status.condition == .running }.count
        VStack(alignment: .leading, spacing: 6) {
            Text(workers.isEmpty ? "No ships yet" : "\(available) of \(FleetFormat.plural(workers.count, "ship")) available")
                .font(.nameplate(28, weight: .bold))
                .fixedSize(horizontal: false, vertical: true)
                .shadow(color: .black.opacity(0.6), radius: 2, y: 1)
            HStack(spacing: 6) {
                if running > 0 { Text("\(running) running") }
                if running > 0, store.stateObservedAt != nil { Text("·") }
                if let observed = store.stateObservedAt {
                    TimeLabel { Text("Checked \(FleetFormat.ago(observed, now: store.now))") }
                } else if !workers.isEmpty {
                    Text("Checking ships…")
                }
            }
            .font(.callout.weight(.medium))
            .foregroundStyle(FleetPalette.gold)
        }
        .accessibilityElement(children: .combine)
    }
}

struct DeviceCardButton: View {
    let store: FleetStore
    let worker: WorkerItem
    @State private var hovering = false

    var body: some View {
        Button {
            store.open(.worker(worker.id))
        } label: {
            DeviceCard(worker: worker, limits: worker.settings?.limits, now: { store.now }, hovering: hovering)
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
        .help("Open \(worker.id)")
        .contextMenu {
            Button("Open") { store.open(.worker(worker.id)) }
            Button("Settings…") { store.sheet = .editWorker(worker.id) }
                .disabled(worker.settings == nil)
        }
    }
}

/// The worker's faceplate: device, nameplate, status lamp, one LED per core, memory and disk.
struct DeviceCard: View {
    let worker: WorkerItem
    let limits: WorkerLimits?
    let now: () -> Date
    var hovering = false

    private var nameplate: some View {
        HStack(spacing: 6) {
            Text(worker.id.uppercased())
                .font(.nameplate(18, weight: .bold)).tracking(1.2)
                .foregroundStyle(FleetPalette.ink).lineLimit(1).help(worker.id)
            if worker.isDefault {
                Image(systemName: "star.fill").font(.system(size: 9)).foregroundStyle(FleetPalette.brass).help("Default ship")
            }
        }
    }

    var body: some View {
        let tint = FleetPalette.color(for: worker.availability.condition)
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                ShipIcon(worker: worker, size: .card)
                VStack(alignment: .leading, spacing: 3) {
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            nameplate.fixedSize()
                            Spacer(minLength: 8)
                            StatusBadge(condition: worker.availability.condition).fixedSize()
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            nameplate
                            StatusBadge(condition: worker.availability.condition)
                        }
                    }
                    HStack(spacing: 5) {
                        Image(systemName: worker.kind.symbolName).accessibilityHidden(true)
                        Text(worker.subtitle).lineLimit(1).help(worker.subtitle)
                    }
                    .font(.callout)
                    .foregroundStyle(.secondary)
                }
            }

            // Every faceplate keeps the same layout; one that hasn't answered is a dark panel.
            MetricsBlock(health: worker.health, tint: tint, minimumDiskGiB: limits?.minFreeDiskGiB)

            HStack(spacing: 6) {
                Rectangle().fill(FleetPalette.plateEdge).frame(height: 1)
                Rectangle().fill(FleetPalette.brass).frame(width: 4, height: 4).rotationEffect(.degrees(45))
                Rectangle().fill(FleetPalette.plateEdge).frame(height: 1)
            }
            .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 7) {
                CapacityLine(worker: worker)
                StatusLine(worker: worker, now: now)
            }

            HStack(spacing: 8) {
                if let observed = worker.observedAt {
                    TimeLabel { Text("Checked \(FleetFormat.ago(observed, now: now()))") }
                }
                Spacer()
                if let warnings = worker.observation?.warnings, !warnings.isEmpty {
                    Label(FleetFormat.plural(warnings.count, "warning"), systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(FleetPalette.hold)
                        .help(warnings.joined(separator: "\n"))
                }
            }
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 13)
        .faceplate(raised: hovering)
        .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Load, memory and disk. Without an answer it draws the same rows dark, so
/// every faceplate keeps one shape and an offline worker reads as powered off.
struct MetricsBlock: View {
    let health: WorkerHealth?
    let tint: Color
    let minimumDiskGiB: Double?

    private static let labelWidth: CGFloat = 70

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            let cores = health?.cpuCount ?? 8
            let load = health?.loadAverage?.first
            CoreStrip(reading: CoreLoad(load: load ?? 0, cores: cores), tint: tint)
                .opacity(health == nil ? 0.6 : 1)
            HStack(spacing: 6) {
                Eyebrow("Load").frame(width: Self.labelWidth, alignment: .leading)
                if let load, health?.cpuCount != nil {
                    Text(FleetFormat.load(load)).font(.data(12, weight: .medium))
                    Text("on \(cores) cores").font(.caption).foregroundStyle(.secondary)
                } else {
                    missing
                }
                Spacer(minLength: 0)
            }
            memoryRow
            diskRow
        }
    }

    private var missing: some View {
        Text("—").font(.data(11)).foregroundStyle(.tertiary).accessibilityLabel("Unknown")
    }

    private var memoryRow: some View {
        HStack(spacing: 8) {
            Eyebrow("Memory").frame(width: Self.labelWidth, alignment: .leading)
            if let total = health?.memTotalBytes, total > 0, let available = health?.memAvailableBytes {
                let pressure = MemoryPressure(level: health?.memPressureLevel)
                MeterBar(fraction: 1 - available / total, tint: FleetPalette.color(forPressure: pressure))
                    .frame(minWidth: 30, maxWidth: 110)
                    .help(pressure.map { "Memory pressure: \($0.title)" } ?? "")
                Text("\(FleetFormat.memory(available)) of \(FleetFormat.memory(total)) free")
                    .font(.data(11))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .fixedSize()
                    .layoutPriority(1)
            } else {
                missing
            }
            Spacer(minLength: 0)
        }
    }

    private var diskRow: some View {
        HStack(spacing: 8) {
            Eyebrow("Disk").frame(width: Self.labelWidth, alignment: .leading)
            if let free = health?.diskFreeBytes {
                let short = minimumDiskGiB.map { free < $0 * 1_073_741_824 } ?? false
                Text("\(FleetFormat.disk(free)) free")
                    .font(.data(11))
                    .foregroundStyle(short ? FleetPalette.stop : .secondary)
                if short, let minimumDiskGiB {
                    Text("needs \(GiB.text(minimumDiskGiB))").font(.caption).foregroundStyle(FleetPalette.stop)
                }
            } else {
                missing
            }
            Spacer(minLength: 0)
        }
    }
}

/// Shared by Overview and the ship page so a busy ship still shows
/// what it can accept. Found and fixed by GPT-6.3 Astra. — GPT-6.3 Astra
struct CapacityLine: View {
    let worker: WorkerItem

    var body: some View {
        let state = worker.availability
        if let slots = state.slots {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) {
                    Text(slots).fixedSize()
                    Spacer(minLength: 0)
                    reports(state)
                }.fixedSize(horizontal: false, vertical: true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(slots)
                    reports(state)
                }
            }
            .font(.callout.weight(.medium))
            .monospacedDigit()
        } else {
            reports(state)
        }
        if let reason = state.reason {
            Text(reason)
                .font(.callout)
                .foregroundStyle(state.condition == .blocked ? FleetPalette.stop : Color.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    @ViewBuilder private func reports(_ state: JobAvailability) -> some View {
        if let pending = state.pending, let limit = state.limit {
            HStack(spacing: 4) {
                if state.nearLimit { Image(systemName: "exclamationmark.triangle.fill") }
                Text("\(pending)/\(limit) pending reports")
            }
            .font(.caption.weight(state.nearLimit ? .semibold : .regular))
            .foregroundStyle(state.atLimit ? FleetPalette.stop : state.nearLimit ? FleetPalette.hold : Color.secondary)
            .fixedSize()
        }
    }
}

struct StatusLine: View {
    let worker: WorkerItem
    let now: () -> Date

    var body: some View {
        let status = worker.status
        if let job = status.job {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "play.fill").font(.system(size: 9)).foregroundStyle(FleetPalette.taxiway)
                VStack(alignment: .leading, spacing: 2) {
                    Text(job.label).font(.data(12, weight: .semibold)).lineLimit(1)
                    TimeLabel { Text(jobDetail(status)) }.font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
            }
        }
        if let reservation = worker.reservations.first(where: { $0.claim?.mode == "shared" }) {
            Label("Shared reservation · \(reservation.label)", systemImage: "lock.fill")
                .font(.callout).foregroundStyle(.secondary).lineLimit(2)
        } else if status.job == nil && worker.availability.condition == .available && worker.availability.slots == nil {
            Text("Ready for work").font(.callout).foregroundStyle(.secondary)
        }
    }

    private func jobDetail(_ status: WorkerStatus) -> String {
        var parts: [String] = []
        if let owner = status.job?.owner { parts.append(owner) }
        if let started = status.job?.startedAt { parts.append(FleetFormat.duration(now().timeIntervalSince(started))) }
        if let detail = status.detail { parts.append(detail) }
        return parts.isEmpty ? "Running" : parts.joined(separator: " · ")
    }
}

struct NoWorkersView: View {
    let store: FleetStore

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                ForEach([DeviceKind.macMini, .macBook, .macStudio], id: \.self) { kind in
                    DeviceGlyph(kind: kind, size: 46).opacity(0.75)
                }
            }
            Text("Add your first ship").font(.nameplate(21, weight: .bold))
            if let error = store.configurationError {
                NoticeLine(text: error, tint: FleetPalette.stop)
                Button("Reload ship settings") { Task { await store.reloadConfiguration() } }
            } else if store.serviceNeedsUpdate {
                Text("Update the service to add ships.")
            } else {
                Text("Choose another Mac or Linux computer to run builds and tests. Only this Mac needs The Fleet.")
                HStack(spacing: 14) {
                    Button("Add ship") { store.sheet = .addWorker }
                        .buttonStyle(.borderedProminent)
                    Link("Set up Agent Bridge", destination: SetupGuide.bridge)
                }
                Text("Already paired? Choose Add ship to use the existing connection.")
                    .font(.callout).foregroundStyle(.secondary)
            }
        }
        .padding(20)
        .frame(maxWidth: 620, alignment: .leading)
        .faceplate()
    }
}
