import React, { useCallback, useState } from 'react';
import { Upload, FileText, AlertCircle, X } from 'lucide-react';

interface DropZoneProps {
  onFilesSelected: (files: File[]) => void;
  label: string;
  accept?: Record<string, string[]>;
  multiple?: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onFilesSelected,
  label,
  accept = { 'image/*': [] },
  multiple = false
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateFiles = (files: File[]): File[] => {
    const validFiles = files.filter((file) => file.type.startsWith('image/'));
    if (validFiles.length !== files.length) {
      setError('ניתן להעלות קבצי תמונה בלבד.');
    } else {
      setError(null);
    }
    if (!multiple && validFiles.length > 1) return [validFiles[0]];
    return validFiles;
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setIsDragging(true);
    if (e.type === 'dragleave') setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) {
        const validFiles = validateFiles(files);
        if (validFiles.length > 0) onFilesSelected(validFiles);
      }
    },
    [onFilesSelected, multiple]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      const validFiles = validateFiles(files);
      if (validFiles.length > 0) onFilesSelected(validFiles);
    }
  };

  return (
    <div className="w-full">
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`
          relative group cursor-pointer
          border-3 border-dashed rounded-2xl p-10
          transition-all duration-300 ease-out
          flex flex-col items-center justify-center gap-4
          ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50 scale-[1.02] shadow-xl'
              : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50'
          }
        `}
      >
        <input
          type="file"
          className="hidden"
          multiple={multiple}
          accept={Object.keys(accept).join(',')}
          onChange={handleChange}
          id={`file-input-${label}`}
        />

        <label htmlFor={`file-input-${label}`} className="absolute inset-0 cursor-pointer" />

        <div
          className={`
          p-4 rounded-full transition-colors duration-300
          ${
            isDragging
              ? 'bg-indigo-100 text-indigo-600'
              : 'bg-slate-100 text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-500'
          }
        `}
        >
          {multiple ? <FileText size={40} /> : <Upload size={40} />}
        </div>

        <div className="text-center z-10">
          <h3 className="text-lg font-bold text-slate-700 mb-1">{label}</h3>
          <p className="text-sm text-slate-400">
            {multiple ? 'ניתן לגרור מספר קבצים או ללחוץ לבחירה' : 'לחץ לבחירת קובץ'}
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 text-red-600 text-sm bg-red-50 p-2 rounded-lg">
          <AlertCircle size={16} />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="mr-auto">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
