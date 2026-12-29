import AppKit
import Foundation

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let source = root.appendingPathComponent("build/icon.svg")
let output = root.appendingPathComponent("build/icon.ico")

guard let sourceImage = NSImage(contentsOf: source) else {
    fatalError("Could not open build/icon.svg")
}

/// Append an ICO directory field in the little-endian byte order required by Windows.
func appendUInt16(_ value: UInt16, to data: inout Data) {
    var littleEndian = value.littleEndian
    data.append(Data(bytes: &littleEndian, count: MemoryLayout<UInt16>.size))
}

/// Append an ICO payload length or offset in little-endian byte order.
func appendUInt32(_ value: UInt32, to data: inout Data) {
    var littleEndian = value.littleEndian
    data.append(Data(bytes: &littleEndian, count: MemoryLayout<UInt32>.size))
}

var pngImages: [(size: Int, data: Data)] = []
for size in [16, 24, 32, 48, 64, 128, 256] {
    let image = NSImage(size: NSSize(width: size, height: size))
    image.lockFocus()
    sourceImage.draw(in: NSRect(x: 0, y: 0, width: size, height: size), from: .zero, operation: .copy, fraction: 1)
    image.unlockFocus()

    guard let tiff = image.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: tiff),
          let png = bitmap.representation(using: .png, properties: [:]) else {
        fatalError("Could not rasterize Windows icon at \(size)px")
    }
    pngImages.append((size, png))
}

var icon = Data([0, 0, 1, 0])
icon.append(UInt8(pngImages.count))
icon.append(0)
let firstImageOffset = 6 + pngImages.count * 16
var imageOffset = firstImageOffset

for image in pngImages {
    let dimension = image.size == 256 ? 0 : UInt8(image.size)
    icon.append(dimension)
    icon.append(dimension)
    icon.append(0)
    icon.append(0)
    appendUInt16(1, to: &icon)
    appendUInt16(32, to: &icon)
    appendUInt32(UInt32(image.data.count), to: &icon)
    appendUInt32(UInt32(imageOffset), to: &icon)
    imageOffset += image.data.count
}

for image in pngImages {
    icon.append(image.data)
}

try icon.write(to: output)
print("Created \(output.path)")
