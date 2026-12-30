"use client";

import React, { useRef, useState } from "react";
import { UploadIcon } from "@/components/icons/Icons";

interface DropzoneProps {
  accept: string;
  title: string;
  subtitle: string;
  onFileSelected: (file: File) => void;
  compact?: boolean;
}

export function Dropzone({
  accept,
  title,
  subtitle,
  onFileSelected,
  compact = false,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={[
        "w-full border-2 border-dashed border-[var(--border-color)] rounded-[4px] cursor-pointer flex flex-col items-center justify-center text-center transition-[background-color,transform] duration-[160ms] ease-[var(--ease-out)]",
        compact ? "px-4 py-6" : "px-6 py-10 sm:py-12",
        dragging
          ? "bg-[var(--accent-lime)] scale-[0.99]"
          : "bg-[var(--bg-subtle)] hover:bg-[#e5e0d1]",
      ].join(" ")}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <span className="w-11 h-11 mb-3 flex items-center justify-center bg-[var(--bg-surface)] border-2 border-[var(--border-color)] shadow-[2px_2px_0_#111111] rounded-[4px]">
        <UploadIcon size={20} />
      </span>
      <span className="font-bold text-sm sm:text-base text-[var(--ink-primary)]">
        {title}
      </span>
      <span className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)]">
        {subtitle}
      </span>
    </div>
  );
}
