// Transcode to H.264 + AAC at a fixed size and bitrate.
// usage: transcode SRC OUT width height videoBitsPerSec fps
import AVFoundation

let a = CommandLine.arguments
let src = URL(fileURLWithPath: a[1]), out = URL(fileURLWithPath: a[2])
let W = Int(a[3])!, H = Int(a[4])!, bps = Int(a[5])!, fps = Int(a[6])!
let asset = AVURLAsset(url: src)
try? FileManager.default.removeItem(at: out)

let reader = try! AVAssetReader(asset: asset)
let vt = asset.tracks(withMediaType: .video)[0]
let vOut = AVAssetReaderVideoCompositionOutput(videoTracks: [vt], videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
let comp = AVMutableVideoComposition(propertiesOf: asset)
comp.renderSize = CGSize(width: W, height: H)
comp.frameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
let instr = AVMutableVideoCompositionInstruction()
instr.timeRange = CMTimeRange(start: .zero, duration: asset.duration)
let li = AVMutableVideoCompositionLayerInstruction(assetTrack: vt)
let s = Double(W) / vt.naturalSize.width
li.setTransform(CGAffineTransform(scaleX: s, y: s), at: .zero)
instr.layerInstructions = [li]
comp.instructions = [instr]
vOut.videoComposition = comp
reader.add(vOut)

var aOut: AVAssetReaderTrackOutput? = nil
if let at = asset.tracks(withMediaType: .audio).first {
    aOut = AVAssetReaderTrackOutput(track: at, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
    reader.add(aOut!)
}

let writer = try! AVAssetWriter(outputURL: out, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: W, AVVideoHeightKey: H,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bps,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: fps * 2,
        AVVideoExpectedSourceFrameRateKey: fps,
    ],
])
vIn.expectsMediaDataInRealTime = false
writer.add(vIn)
var aIn: AVAssetWriterInput? = nil
if aOut != nil {
    aIn = AVAssetWriterInput(mediaType: .audio, outputSettings: [
        AVFormatIDKey: kAudioFormatMPEG4AAC, AVNumberOfChannelsKey: 2, AVSampleRateKey: 48000, AVEncoderBitRateKey: 128000,
    ])
    writer.add(aIn!)
}
reader.startReading()
writer.startWriting()
writer.startSession(atSourceTime: .zero)
let group = DispatchGroup()
func pump(_ input: AVAssetWriterInput, _ output: AVAssetReaderOutput, _ q: String) {
    group.enter()
    input.requestMediaDataWhenReady(on: DispatchQueue(label: q)) {
        while input.isReadyForMoreMediaData {
            if let b = output.copyNextSampleBuffer() { input.append(b) } else { input.markAsFinished(); group.leave(); return }
        }
    }
}
pump(vIn, vOut, "v")
if let ai = aIn, let ao = aOut { pump(ai, ao, "a") }
group.wait()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }
sem.wait()
print(writer.status == .completed ? "ok" : "failed \(String(describing: writer.error))")
