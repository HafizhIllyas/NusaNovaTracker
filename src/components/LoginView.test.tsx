import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as api from '../lib/api'
import { LoginView } from './LoginView'

describe('LoginView (hardened)', () => {
  it('renders only Sign In without public Create Account tab or demo credentials', () => {
    render(<LoginView onSuccess={vi.fn()} />)

    expect(screen.queryByRole('tab', { name: 'Create Account' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Seeded Demo Accounts/i)).not.toBeInTheDocument()
    expect(screen.getByText(/Accounts are managed by your administrator/i)).toBeInTheDocument()
  })

  it('submits login credentials and surfaces errors on failure', async () => {
    const loginSpy = vi
      .spyOn(api, 'login')
      .mockRejectedValueOnce(new Error('Invalid username or password'))
    const onSuccess = vi.fn()

    render(<LoginView onSuccess={onSuccess} />)
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Ameera' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-pass-99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid username or password')
    })
    expect(loginSpy).toHaveBeenCalledWith('Ameera', 'test-pass-99')
    expect(onSuccess).not.toHaveBeenCalled()
  })
})
