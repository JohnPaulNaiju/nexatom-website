"""Convert a STEP assembly (with colours) to binary glTF using OpenCascade's XCAF reader/writer."""
import sys

from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString, TCollection_AsciiString
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.TDF import TDF_LabelSequence
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.RWGltf import RWGltf_CafWriter
from OCP.TColStd import TColStd_IndexedDataMapOfStringString
from OCP.Message import Message_ProgressRange
from OCP.IFSelect import IFSelect_RetDone
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib

src, dst = sys.argv[1], sys.argv[2]
lin_defl = float(sys.argv[3]) if len(sys.argv) > 3 else 0.2
ang_defl = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5

doc = TDocStd_Document(TCollection_ExtendedString("XmlOcaf"))
reader = STEPCAFControl_Reader()
reader.SetColorMode(True)
reader.SetNameMode(True)
reader.SetLayerMode(True)
if reader.ReadFile(src) != IFSelect_RetDone:
    sys.exit("read failed")
reader.Transfer(doc)

shape_tool = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
labels = TDF_LabelSequence()
shape_tool.GetFreeShapes(labels)
print("free shapes:", labels.Length())
for i in range(1, labels.Length() + 1):
    shape = shape_tool.GetShape_s(labels.Value(i))
    box = Bnd_Box()
    BRepBndLib.Add_s(shape, box)
    print("bbox", [round(v, 2) for v in box.Get()])
    BRepMesh_IncrementalMesh(shape, lin_defl, False, ang_defl, True)

writer = RWGltf_CafWriter(TCollection_AsciiString(dst), True)
writer.SetMergeFaces(True)
ok = writer.Perform(doc, TColStd_IndexedDataMapOfStringString(), Message_ProgressRange())
print("write ok:", ok)
