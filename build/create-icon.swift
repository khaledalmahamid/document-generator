import AppKit
import Foundation

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let source = root.appendingPathComponent("build/icon.svg")
let iconset = root.appendingPathComponent("build/icon.iconset")
let output = root.appendingPathComponent("build/icon.icns")
let manager = FileManager.default

if manager.fileExists(atPath: iconset.path) {
    try manager.removeItem(at: iconset)
}
try manager.createDirectory(at: iconset, withIntermediateDirectories: true)

guard let sourceImage = NSImage(contentsOf: source) else {
    fatalError("Could not open build/icon.svg")
}

let sizes = [16, 32, 128, 256, 512]
for size in sizes {
    for scale in [1, 2] {
        let pixels = size * scale
        let image = NSImage(size: NSSize(width: pixels, height: pixels))
        image.lockFocus()
        sourceImage.draw(in: NSRect(x: 0, y: 0, width: pixels, height: pixels), from: .zero, operation: .copy, fraction: 1)
        image.unlockFocus()

        guard let representation = NSBitmapImageRep(data: image.tiffRepresentation!),
              let png = representation.representation(using: .png, properties: [:]) else {
            fatalError("Could not rasterize icon at \(pixels)px")
        }
        let suffix = scale == 2 ? "@2x" : ""
        let file = iconset.appendingPathComponent("icon_\(size)x\(size)\(suffix).png")
        try png.write(to: file)
    }
}

let representations: [(String, String)] = [
    ("icp4", "icon_16x16.png"),
    ("icp5", "icon_16x16@2x.png"),
    ("icp6", "icon_32x32@2x.png"),
    ("ic07", "icon_128x128.png"),
    ("ic08", "icon_256x256.png"),
    ("ic09", "icon_512x512.png"),
    ("ic10", "icon_512x512@2x.png"),
]
var payload = Data()
for (type, filename) in representations {
    let imageData = try Data(contentsOf: iconset.appendingPathComponent(filename))
    var chunkLength = UInt32(imageData.count + 8).bigEndian
    payload.append(Data(type.utf8))
    payload.append(Data(bytes: &chunkLength, count: 4))
    payload.append(imageData)
}
var totalLength = UInt32(payload.count + 8).bigEndian
var iconData = Data("icns".utf8)
iconData.append(Data(bytes: &totalLength, count: 4))
iconData.append(payload)
try iconData.write(to: output)
try manager.removeItem(at: iconset)
print("Created \(output.path)")
