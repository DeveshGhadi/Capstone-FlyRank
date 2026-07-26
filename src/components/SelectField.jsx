import React from 'react';

export const SelectField = React.forwardRef(({ label, options, error, id, ...props }, ref) => {
  const selectId = id || props.name;
  const errorId = `${selectId}-error`;

  return (
    <div className="flex flex-col mb-4">
      <label htmlFor={selectId} className="mb-1 text-sm font-semibold text-gray-700">
        {label}
      </label>
      <select
        id={selectId}
        ref={ref}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errorId : undefined}
        className={`px-4 py-2 border rounded-md focus:outline-none focus:ring-2 bg-white transition-colors ${
          error 
            ? 'border-red-500 focus:ring-red-500' 
            : 'border-gray-300 focus:ring-blue-500'
        }`}
        {...props}
      >
        <option value="" disabled>Select an option</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <span id={errorId} className="mt-1 text-sm text-red-500">
          {error.message}
        </span>
      )}
    </div>
  );
});

SelectField.displayName = 'SelectField';