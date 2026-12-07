import { useCallback, useEffect, useState } from "react";
import { FolderOpen, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import { safeInvoke } from "@/stores/appStore";

export function LogsPanel() {
    const [files, setFiles] = useState<string[]>([]);
    const [selectedFile, setSelectedFile] = useState<string>("");
    const [content, setContent] = useState<string>("");

    const loadContent = useCallback(async (file: string) => {
        const text = await safeInvoke<string>("get_log_file_content", {
            fileName: file,
        });
        setContent(text ?? "");
    }, []);

    const loadFiles = useCallback(async () => {
        const list = (await safeInvoke<string[]>("list_log_files")) ?? [];
        setFiles(list);
        const target =
            selectedFile && list.includes(selectedFile)
                ? selectedFile
                : (list[0] ?? "");
        if (target && target !== selectedFile) {
            setSelectedFile(target);
        } else if (target) {
            await loadContent(target);
        }
    }, [selectedFile, loadContent]);

    useEffect(() => {
        void loadFiles();
    }, [loadFiles]);

    useEffect(() => {
        if (!selectedFile) return;
        void loadContent(selectedFile);
    }, [selectedFile, loadContent]);

    return (
        <section className="rounded-md border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-card p-5 space-y-4">
            <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-tight">
                    Logs & Crash Reports
                </h2>
                <div className="flex items-center gap-2">
                    <Button
                        variant="secondary"
                        onClick={() => void loadFiles()}
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh</span>
                    </Button>
                    <Button
                        variant="secondary"
                        onClick={() => void safeInvoke("open_logs_folder")}
                    >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Open Logs Folder</span>
                    </Button>
                </div>
            </div>

            {files.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-geist-muted">
                    No log files found yet. Run inside Tauri to inspect session
                    logs and crash reports.
                </p>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                        {files.map((file) => (
                            <button
                                key={file}
                                type="button"
                                onClick={() => setSelectedFile(file)}
                                className={`w-full text-left px-2.5 py-1.5 rounded-sm text-xs tabular-nums truncate border ${
                                    selectedFile === file
                                        ? "border-ink dark:border-white bg-neutral-100 dark:bg-geist-surface font-medium"
                                        : "border-transparent hover:bg-neutral-50 dark:hover:bg-geist-surface"
                                }`}
                            >
                                {file}
                            </button>
                        ))}
                    </div>
                    <pre className="md:col-span-3 h-72 overflow-auto rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-neutral-50 dark:bg-black p-3 text-[11px] font-sans tabular-nums whitespace-pre-wrap">
                        {content || "Empty log file."}
                    </pre>
                </div>
            )}
        </section>
    );
}
