import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { settingsSchema } from '../schemas/settingsSchema';
import { InputField } from '../components/InputField';
import { SelectField } from '../components/SelectField';
import { CheckboxField } from '../components/CheckboxField';

export const SettingsDashboard = () => {
  const [isSuccess, setIsSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isValid, isSubmitting },
    reset
  } = useForm({
    resolver: zodResolver(settingsSchema),
    mode: 'onChange', // Validates continuously to enable/disable button
    defaultValues: {
      fullName: '',
      email: '',
      theme: 'system',
      language: '',
      notifications: false,
      password: '',
      confirmPassword: ''
    }
  });

  const onSubmit = async (data) => {
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1000));
    console.log('Saved settings:', data);
    setIsSuccess(true);
    reset(); // Clear form after success
    
    // Clear success message after 3 seconds
    setTimeout(() => setIsSuccess(false), 3000);
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto bg-white p-6 sm:p-8 rounded-xl shadow-lg">
        <h1 className="text-2xl font-bold text-gray-900 mb-6 border-b pb-4">
          User Settings
        </h1>

        {isSuccess && (
          <div className="mb-6 p-4 bg-green-50 border-l-4 border-green-500 text-green-700 rounded" role="alert">
            <p className="font-medium">Success!</p>
            <p className="text-sm">Your settings have been saved successfully.</p>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-2" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            <InputField
              label="Full Name"
              {...register('fullName')}
              error={errors.fullName}
              placeholder="John Doe"
            />
            <InputField
              label="Email Address"
              type="email"
              {...register('email')}
              error={errors.email}
              placeholder="john@example.com"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            <SelectField
              label="Theme Preference"
              {...register('theme')}
              error={errors.theme}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'System Default' }
              ]}
            />
            <SelectField
              label="Language"
              {...register('language')}
              error={errors.language}
              options={[
                { value: 'en', label: 'English' },
                { value: 'es', label: 'Spanish' },
                { value: 'fr', label: 'French' }
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            <InputField
              label="New Password"
              type="password"
              {...register('password')}
              error={errors.password}
            />
            <InputField
              label="Confirm Password"
              type="password"
              {...register('confirmPassword')}
              error={errors.confirmPassword}
            />
          </div>

          <div className="pt-4 border-t mt-6">
            <CheckboxField
              label="Receive email notifications"
              {...register('notifications')}
              error={errors.notifications}
            />
          </div>

          <div className="pt-6 flex justify-end">
            <button
              type="submit"
              disabled={!isValid || isSubmitting}
              className={`px-6 py-2 rounded-md font-semibold text-white transition-all ${
                !isValid || isSubmitting
                  ? 'bg-gray-400 cursor-not-allowed opacity-70'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-md hover:shadow-lg'
              }`}
            >
              {isSubmitting ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};