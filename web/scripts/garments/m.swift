import Vision
import CoreImage
import Foundation
let ctx=CIContext()
for c in ["t-shirts","hoodies","caps"]{
 let u=URL(fileURLWithPath:"seg/\(c).png")
 let h=VNImageRequestHandler(url:u,options:[:]); let r=VNGenerateForegroundInstanceMaskRequest()
 do{ try h.perform([r]); guard let o=r.results?.first else{print(c,"none");continue}
 let pb=try o.generateScaledMaskForImage(forInstances:o.allInstances,from:h)
 let im=CIImage(cvPixelBuffer:pb)
 try ctx.writePNGRepresentation(of:im,to:URL(fileURLWithPath:"seg/\(c)-mask.png"),format:.L8,colorSpace:CGColorSpace(name:CGColorSpace.linearGray)!)
 print(c,o.allInstances.count,im.extent)}catch{print(c,error)}
}
