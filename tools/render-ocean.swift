// Offline artwork for the Overview. The app only decodes the finished water strip.
// The camera looks along +z. Distances are metres and time is in seconds. — GPT-6.3 Astra
import Foundation
import simd

let width = 1440, height = width / 6, fps = 24, seconds = 18
let swellPeriod: Float = 12  // Play 12 seconds of sea over 18 seconds in the background.
let focal = Float(width) * 0.78, eye: Float = 3.4
let sun: Float = 1582 / 2172

// Deep-water dispersion, with frequencies on whole loop harmonics so position
// and velocity agree at the cut. Two cross swells break up the wind waves. — GPT-6.3 Astra
struct Wave {
    let harmonic, amplitude, phase, kx, kz: Float
    init(_ cycles: Float, _ metres: Float, _ angle: Float, _ offset: Float) {
        harmonic = cycles
        amplitude = metres
        phase = offset
        let frequency = cycles * 2 * .pi / swellPeriod
        let k = frequency * frequency / 9.81
        kx = k * sin(angle)
        kz = k * cos(angle)
    }
}

let sea = [
    Wave(3, 0.54, -0.38, 5.1), Wave(4, 0.39, 0.54, 1.3),
    Wave(5, 0.25, -0.72, 2.3), Wave(6, 0.135, 0.18, 3.7),
    Wave(7, 0.079, 0.9, 0.8), Wave(8, 0.056, -0.56, 2.8),
    Wave(9, 0.061, -0.24, 1.2), Wave(9, 0.038, 1.18, 4.9),
    Wave(10, 0.036, 0.25, 2.7), Wave(11, 0.026, -0.14, 4.6),
    Wave(13, 0.015, -0.87, 0.27), Wave(15, 0.011, 0.63, 4.3),
    Wave(16, 0.013, -0.09, 0.4), Wave(17, 0.012, -1.03, 1.6),
    Wave(18, 0.008, -0.31, 2.4), Wave(22, 0.005, 0.88, 0.5)
]

func saturate(_ x: Float) -> Float { max(0, min(1, x)) }
func bell(_ x: Float) -> Float { 1 / (1 + x * x) }
typealias RGB = SIMD3<Float>

// Project successive rows from the horizon towards the camera. A nearer
// wave can hide a farther one. Each sample stores height and both slopes.
// Fade out wavelengths smaller than the projected pixel footprint. — GPT-6.3 Astra
func render(_ frame: Int) -> [UInt8] {
    let time = 2 * Float.pi * Float(frame) / Float(seconds * fps)
    let scale = 4  // Subsample vertically so thin highlights survive at the horizon.
    var surface = [SIMD3<Float>](repeating: .zero, count: width)
    var previous = surface
    var screen = [SIMD3<Float>](repeating: .zero, count: width * height * scale)
    var last = [Float](repeating: 0, count: width)
    let gold = RGB(255, 158, 60)
    let turquoise = RGB(6, 73, 66)
    for row in 1...(height * scale * 2) {
        let y = Float(row) / Float(scale)
        let z = eye * focal / y
        let dx = z / focal
        for i in surface.indices { surface[i] = .zero }
        for wave in sea {
            let filter = saturate(1.25 - 0.23 * abs(wave.kz) * z / y)
            if filter == 0 { continue }
            let phase = wave.kz * z + wave.phase + time * wave.harmonic - wave.kx * dx * Float(width / 2)
            let step = wave.kx * dx
            let cs = cos(step), sn = sin(step)
            var c = cos(phase) * wave.amplitude * filter, s = sin(phase) * wave.amplitude * filter
            for i in surface.indices {
                surface[i] += SIMD3(s, wave.kx * c, wave.kz * c)
                (s, c) = (s * cs + c * sn, c * cs - s * sn)
            }
        }
        for i in surface.indices {
            let p = surface[i]
            let next = Float(row) * (1 - p.x / eye)
            let start = last[i]
            last[i] = next
            guard Int(next) > Int(start) else { continue }
            let end = min(height * scale, Int(next))
            guard end > Int(start) else { continue }
            let delta = (p - previous[i]) / (next - start)
            for j in Int(start)..<end {
                screen[j * width + i] = previous[i] + delta * (Float(j + 1) - start)
            }
        }
        swap(&surface, &previous)
    }

    // Shade after visibility. Light catches the leading edge of a crest,
    // and the broken reflection follows the sun in the painted sky.
    var pixels = [UInt8](repeating: 0, count: width * height * 3)
    for y in 0..<height {
        let v = Float(y)
        for i in 0..<width {
            let x = Float(i) / Float(width)
            let dxSun = x - sun
            let path = bell(dxSun / (0.035 + 0.00044 * v))
            let scatter = bell(dxSun / 0.23)
            let lit = 0.36 + 0.64 * saturate((x - 0.19) * 1.76)
            var sum = RGB.zero
            for k in 0..<scale {
                let index = (y * scale + k) * width + i
                let p = screen[index]
                let rise = index >= width ? p.x - screen[index - width].x : 0
                let t = v + Float(k) / Float(scale)
                let ripple = sin(1.22 * t + 103 * x + 8 * time) + sin(2.85 * t - 51 * x + 11 * time)
                           + sin(0.75 * t - 185 * x + 5 * time + 8 * p.x)
                let lines = 5.9 * t + 84 * x + 15 * p.x + 1.4 * ripple
                let grain = sin(lines + 11 * time + 1.78 * sin(x * 290 + 5 * time))
                let slope = p.z + 0.031 * ripple + 0.03 * grain
                let fresnel = saturate(0.38 - 3.6 * slope)
                let crest = saturate((p.x + 0.35) * 0.79)
                let specular = bell((dxSun - 0.26 * p.y + 0.008 * ripple) / 0.021)
                             * bell((slope + t / focal * 0.44) / 0.039)
                let rim = saturate(0.23 - slope * 5.1) * (0.14 + 0.86 * crest)
                let edge = saturate(rise * 3) * (2.7 + 0.38 * ripple + 0.67 * grain)
                let color = RGB(2, 14, 19) + turquoise * (0.05 + 0.34 * crest + 0.60 * fresnel + 0.075 * grain - 0.14 * p.z)
                let foam = saturate(6 * p.x - 3.5) * saturate(0.38 + 0.26 * ripple + 0.36 * grain - 2.1 * p.z)
                let light = scatter * (0.52 * rim + edge + 0.8 * foam)
                          + path * (0.03 + 0.66 * fresnel) + 2.0 * specular
                sum += color + gold * (light / (1 + 0.46 * light))
            }
            let color = sum * (lit / Float(scale))
            let offset = (y * width + i) * 3
            for channel in 0..<3 { pixels[offset + channel] = UInt8(max(0, min(255, color[channel]))) }
        }
    }
    return pixels
}

// Stream one frame at a time to a silent local file. No encoder, simulation
// or network access is needed in the shipping app. — GPT-6.3 Astra
let encoder = Process()
let frames = Pipe()
encoder.executableURL = URL(fileURLWithPath: "/usr/bin/env")
encoder.arguments = [
    "ffmpeg", "-nostdin", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
    "-s", "\(width)x\(height)", "-r", String(fps), "-i", "-", "-vf", "scale=out_color_matrix=bt709",
    "-an", "-c:v", "libx264", "-threads", "3", "-preset", "slow", "-crf", "19", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709", "-movflags", "+faststart",
    "-y", "desktop/Sources/FleetUI/Artwork/Ocean.mp4"
]
encoder.standardInput = frames
try encoder.run()
for index in 0..<(fps * seconds) {
    try frames.fileHandleForWriting.write(contentsOf: Data(render(index)))
}
try frames.fileHandleForWriting.close()
encoder.waitUntilExit()
exit(encoder.terminationStatus)
