import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';

interface FormFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}

const FormField = memo(function FormField({
  label,
  required,
  error,
  helperText,
  children,
  className,
  htmlFor,
}: FormFieldProps) {
  return (
    <div className={cn('w-full', className)}>
      <Typography variant="label" as="label" htmlFor={htmlFor}
        className="mb-1.5 block">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </Typography>
      {children}
      {error && (
        <Typography variant="bodySm" className="mt-1.5 text-red-600" role="alert">
          {error}
        </Typography>
      )}
      {!error && helperText && (
        <Typography variant="bodySm" className="mt-1.5 text-slate-500">{helperText}</Typography>
      )}
    </div>
  );
});

export default FormField;
