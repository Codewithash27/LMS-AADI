import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { OfflineNotice, useAssistantStatus, type AssistantCourses } from "./course-assistant-chat";

type Material = { source: string; file_type: string; chunks: number };

const ACCEPT = ".pdf,.docx,.xlsx,.xls,.csv";

/** Admins: upload / list / delete the files the Course Assistant answers from. */
export default function CourseMaterialsManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const { data } = useQuery<AssistantCourses>({ queryKey: ["/api/course-assistant/courses"] });
  const { data: status } = useAssistantStatus();
  const [courseId, setCourseId] = useState<string>("");
  const [uploading, setUploading] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const courses = data?.courses ?? [];
  useEffect(() => {
    if (!courseId && courses.length) setCourseId(String(courses[0].id));
  }, [courses, courseId]);

  const listKey = [`/api/course-assistant/courses/${courseId}/documents`];
  const materials = useQuery<{ documents: Material[] }>({
    queryKey: listKey,
    enabled: !!courseId && status?.online !== false,
    retry: false,
  });

  async function upload(file: File | null) {
    if (!file || !courseId) return;
    setUploading(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/course-assistant/courses/${courseId}/documents`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || "Upload failed.");
      toast({
        title: body.already_indexed ? "Already added" : "File added",
        description: body.already_indexed
          ? `${body.source} was already in this course.`
          : `${body.source} is ready: ${body.chunks} passages the assistant can answer from.`,
      });
      await queryClient.invalidateQueries({ queryKey: listKey });
    } catch (error: any) {
      toast({ title: "Could not add the file", description: error.message, variant: "destructive" });
    } finally {
      setUploading(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function remove(source: string) {
    try {
      await apiRequest(
        "DELETE",
        `/api/course-assistant/courses/${courseId}/documents?source=${encodeURIComponent(source)}`,
      );
      toast({ title: "File removed", description: `${source} is no longer used for answers.` });
      await queryClient.invalidateQueries({ queryKey: listKey });
    } catch (error: any) {
      toast({ title: "Could not remove the file", description: error.message, variant: "destructive" });
    } finally {
      setToDelete(null);
    }
  }

  const docs = materials.data?.documents ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-lg">Course materials</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            The assistant answers only from the files added here. Students see answers only for courses they are
            enrolled in. Don't upload quiz or exam answers.
          </p>
        </div>
        <Select value={courseId} onValueChange={setCourseId}>
          <SelectTrigger className="w-[260px]" aria-label="Course">
            <SelectValue placeholder="Choose a course" />
          </SelectTrigger>
          <SelectContent>
            {courses.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="space-y-4">
        {status && !status.online && <OfflineNotice />}

        {courses.length === 0 ? (
          <p className="text-sm text-muted-foreground">Create a course first, then add its materials here.</p>
        ) : (
          <>
            <div className="flex flex-col gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-medium">Add a file to this course</p>
                <p className="text-muted-foreground">PDF, Word (.docx), Excel or CSV · up to 25 MB</p>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                id="course-material-file"
                onChange={(e) => upload(e.target.files?.[0] ?? null)}
                disabled={!!uploading || status?.online === false}
              />
              <Button asChild disabled={!!uploading || status?.online === false}>
                <label htmlFor="course-material-file" className="cursor-pointer">
                  {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {uploading ? "Reading the file…" : "Upload file"}
                </label>
              </Button>
            </div>
            {uploading && (
              <p className="text-sm text-muted-foreground">
                Reading <span className="font-medium">{uploading}</span>. Large PDFs can take a minute.
              </p>
            )}

            {materials.isLoading && courseId ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading materials…
              </div>
            ) : materials.isError ? (
              <p className="text-sm text-red-700">{(materials.error as Error).message}</p>
            ) : docs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No files yet. Upload the course notes to get started.</p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {docs.map((d) => (
                  <li key={d.source} className="flex items-center justify-between gap-3 p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <FileText className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium" title={d.source}>{d.source}</p>
                        <p className="text-xs text-muted-foreground">{d.chunks} passages</p>
                      </div>
                      <Badge variant="secondary" className="uppercase">{d.file_type}</Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setToDelete(d.source)}
                      aria-label={`Remove ${d.source}`}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this file?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete} will no longer be used to answer questions in this course. You can upload it again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && remove(toDelete)}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
