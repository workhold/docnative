import Foundation
import ImageIO
import Vision

do {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
          let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 3000
          ] as CFDictionary)
    else { throw CocoaError(.fileReadCorruptFile) }

    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = CommandLine.arguments.contains("eng") ? ["en-US"] : ["zh-Hans", "en-US"]
    try VNImageRequestHandler(cgImage: image).perform([request])
    let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    FileHandle.standardOutput.write(try JSONEncoder().encode(["text": text]))
} catch {
    FileHandle.standardError.write(Data("图片无法识别".utf8))
    exit(1)
}
