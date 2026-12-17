// Crop regions out of a video: either a muted H.264 clip or a JPEG still.
// Rects are given in a 1280x720 reference frame and scaled to the source size.
// usage:
//   cropper clip  SRC OUT start dur x y w h outWidth
//   cropper still SRC OUT time      x y w h outWidth
import AVFoundation
import AppKit

let a = CommandLine.arguments
let mode = a[1]
let src = URL(fileURLWithPath: a[2])
let out = URL(fileURLWithPath: a[3])
let asset = AVURLAsset(url: src)
let vt = asset.tracks(withMediaType: .video)[0]
let natural = vt.naturalSize
let k = natural.width / 1280.0

func rect(_ i: Int) -> CGRect {
    CGRect(x: Double(a[i])! * k, y: Double(a[i + 1])! * k, width: Double(a[i + 2])! * k, height: Double(a[i + 3])! * k)
}

if mode == "still" {
    let t = Double(a[4])!
    let r = rect(5)
    let outW = Double(a[9])!
    let g = AVAssetImageGenerator(asset: asset)
    g.requestedTimeToleranceBefore = .zero
    g.requestedTimeToleranceAfter = .zero
    let full = try! g.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil)
    let crop = full.cropping(to: r)!
    let outH = (outW * r.height / r.width).rounded()
    let img = NSImage(size: NSSize(width: outW, height: outH))
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(outW), pixelsHigh: Int(outH), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current?.imageInterpolation = .high
    NSImage(cgImage: crop, size: .zero).draw(in: NSRect(x: 0, y: 0, width: outW, height: outH))
    NSGraphicsContext.restoreGraphicsState()
    _ = img
    let data = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.82])!
    try! data.write(to: out)
    print("still", out.lastPathComponent, Int(outW), Int(outH), data.count)
    exit(0)
}

// clip
let start = Double(a[4])!, dur = Double(a[5])!
let r = rect(6)
let outW = Double(a[10])!
var outH = (outW * r.height / r.width).rounded()
if Int(outH) % 2 == 1 { outH += 1 }
let scale = outW / r.width

let comp = AVMutableComposition()
let ct = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
let range = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600), duration: CMTime(seconds: dur, preferredTimescale: 600))
try! ct.insertTimeRange(range, of: vt, at: .zero)

let instr = AVMutableVideoCompositionInstruction()
instr.timeRange = CMTimeRange(start: .zero, duration: range.duration)
let li = AVMutableVideoCompositionLayerInstruction(assetTrack: ct)
var tf = CGAffineTransform(translationX: -r.origin.x, y: -r.origin.y)
tf = tf.concatenating(CGAffineTransform(scaleX: scale, y: scale))
li.setTransform(tf, at: .zero)
instr.layerInstructions = [li]
let vc = AVMutableVideoComposition()
vc.instructions = [instr]
vc.renderSize = CGSize(width: outW, height: outH)
vc.frameDuration = CMTime(value: 1, timescale: 30)

let ex = AVAssetExportSession(asset: comp, presetName: AVAssetExportPreset1920x1080)!
ex.videoComposition = vc
ex.outputURL = out
ex.outputFileType = .mp4
ex.shouldOptimizeForNetworkUse = true
try? FileManager.default.removeItem(at: out)
let sem = DispatchSemaphore(value: 0)
ex.exportAsynchronously { sem.signal() }
sem.wait()
if ex.status != .completed { print("FAILED", ex.error as Any); exit(1) }
let size = (try! FileManager.default.attributesOfItem(atPath: out.path)[.size] as! NSNumber).intValue
print("clip", out.lastPathComponent, Int(outW), Int(outH), size)
