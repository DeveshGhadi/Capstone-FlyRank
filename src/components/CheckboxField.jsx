import React from 'react';

export const CheckboxField = React.forwardRef(({ label, error, id, ...props }, ref) => {
  const checkboxId = id || props.name;
  const errorId = `${checkboxId}-error`;

  return (
    <div className="flex flex-col mb-4">
      <div className="flex items-center">
        <input
          id={checkboxId}
          type="checkbox"
          ref={ref}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : undefined}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
          {...props}
        />
        <label htmlFor={checkboxId} className="ml-2 text-sm font-medium text-gray-700">
          {label}
        </label>
      </div>
      {error && (
        <span id={errorId} className="mt-1 text-sm text-red-500">
          {error.message}
        </span>
      )}
    </div>
  );
});

CheckboxField.displayName = 'CheckboxField';