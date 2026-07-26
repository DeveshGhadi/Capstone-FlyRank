import React from 'react';

export const InputField = React.forwardRef(({ label, type = 'text', error, id, ...props }, ref) => {
  const inputId = id || props.name;
  const errorId = `${inputId}-error`;

  return (
    <div className="flex flex-col mb-4">
      <label htmlFor={inputId} className="mb-1 text-sm font-semibold text-gray-700">
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        ref={ref}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errorId : undefined}
        className={`px-4 py-2 border rounded-md focus:outline-none focus:ring-2 transition-colors ${
          error 
            ? 'border-red-500 focus:ring-red-500' 
            : 'border-gray-300 focus:ring-blue-500'
        }`}
        {...props}
      />
      {error && (
        <span id={errorId} className="mt-1 text-sm text-red-500">
          {error.message}
        </span>
      )}
    </div>
  );
});

InputField.displayName = 'InputField';