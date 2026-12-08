import { useState } from "react";
import type { InputHTMLAttributes, ChangeEvent } from "react";
import { ArrowUpCircle } from "lucide-react";

export interface InputFileProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "placeholder"
> {
  accept:
    | "image/*"
    | ".pdf"
    | ".pdf,.jpg,.jpeg,.png"
    | ".docx"
    | ".jpg"
    | ".csv"
    | ".jpeg"
    | ".png"
    | ".jpg,.jpeg,.png";
  placeholder?: string;
  hasError?: boolean;
}

export function InputFile({
  accept,
  placeholder = "Sube tu archivo aquí",
  hasError = false,
  disabled = false,
  multiple,
  className = "",
  onChange,
  ...restOfProps
}: InputFileProps) {
  const [fileName, setFileName] = useState("");

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) {
      setFileName("");
    } else if (files.length === 1) {
      setFileName(files[0].name);
    } else {
      setFileName(`${files.length} archivos seleccionados`);
    }
    onChange?.(e);
  };

  return (
    <label
      className={`font-merriweather border-2 text-[16px] flex w-full items-center rounded-lg p-3 text-sm transition-colors focus-within:ring-2 ${
        disabled
          ? "cursor-not-allowed bg-gray-100 text-gray-400"
          : "cursor-pointer bg-white"
      } ${
        hasError
          ? "border-eventos-error focus-within:border-eventos-error focus-within:ring-red-200"
          : "border-secondary focus-within:ring-blue-100"
      } ${className}`}
    >
      <div className="flex w-full min-w-0 items-center justify-between gap-3">
        <span
          className={`min-w-0 truncate ${
            fileName && !disabled ? "text-gray-900" : "text-gray-400"
          }`}
        >
          {fileName || placeholder}
        </span>
        <ArrowUpCircle
          className="h-6 w-6 shrink-0 text-current"
          aria-hidden="true"
        />
      </div>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-invalid={hasError}
        className="sr-only"
        onChange={handleChange}
        {...restOfProps}
      />
    </label>
  );
}

export default InputFile;
