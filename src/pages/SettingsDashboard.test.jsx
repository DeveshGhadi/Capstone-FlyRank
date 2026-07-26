import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsDashboard } from '../pages/SettingsDashboard';

describe('SettingsDashboard', () => {
  it('disables submit button initially', () => {
    render(<SettingsDashboard />);
    expect(screen.getByRole('button', { name: /save settings/i })).toBeDisabled();
  });

  it('shows validation errors for invalid inputs', async () => {
    render(<SettingsDashboard />);
    const emailInput = screen.getByLabelText(/email address/i);
    
    await userEvent.type(emailInput, 'invalid-email');
    
    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
  });

  it('enables submit button when valid and shows success on submit', async () => {
    render(<SettingsDashboard />);
    
    await userEvent.type(screen.getByLabelText(/full name/i), 'John Doe');
    await userEvent.type(screen.getByLabelText(/email address/i), 'test@test.com');
    await userEvent.selectOptions(screen.getByLabelText(/language/i), 'en');
    await userEvent.type(screen.getByLabelText(/new password/i), 'Password123');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'Password123');
    
    const submitBtn = screen.getByRole('button', { name: /save settings/i });
    
    await waitFor(() => expect(submitBtn).toBeEnabled());
    
    fireEvent.click(submitBtn);
    
    expect(
      await screen.findByText(/your settings have been saved successfully/i, {}, { timeout: 2000 })
    ).toBeInTheDocument();
  });
});