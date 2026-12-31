"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiForm, F, Submit } from "@/components/ui/form";
import { toast, useClose } from "@/components/admin/act";
export function Upload() { const [o, set] = useState("hotel"), close = useClose(), r = useRouter();
  return <ApiForm to="/media" build={(_, f) => f} onDone={() => { toast("Uploaded"); close(); r.refresh(); }} className="grid gap-4"><label className="text-sm font-medium">File<input type="file" name="file" accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf" className="field mt-1.5" /></label><F name="title" label="Title" /><F name="origin" label="Whose work is it?" value={o} onChange={(e: any) => set(e.target.value)} options={[{ id: "hotel", label: "The hotel's own" }, { id: "regional", label: "Someone else's, used under a licence" }, { id: "illustration", label: "An illustration made for the hotel" }]} />{o === "regional" && <><F name="author" label="Author" /><F name="source_url" label="Link to the source" type="url" /><F name="license" label="Licence" placeholder="CC BY-SA 4.0" /></>}<Submit className="btn-forest btn-sm justify-self-start">Upload</Submit></ApiForm>; }
