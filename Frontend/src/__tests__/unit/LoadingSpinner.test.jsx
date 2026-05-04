import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import LoadingSpinner from '../../components/LoadingSpinner'

describe('LoadingSpinner', () => {
  it('renders spinner with default message', () => {
    render(<LoadingSpinner />)
    const spinner = screen.getByRole('status')
    expect(spinner).toBeInTheDocument()
    expect(spinner).toHaveAttribute('aria-label', 'Loading...')
  })

  it('renders spinner with custom message', () => {
    render(<LoadingSpinner message="Loading workflow..." />)
    const spinner = screen.getByRole('status')
    expect(spinner).toHaveAttribute('aria-label', 'Loading workflow...')
    expect(screen.getByText('Loading workflow...')).toBeInTheDocument()
  })

  it('renders spinner without message when message is empty string', () => {
    render(<LoadingSpinner message="" />)
    const spinner = screen.getByRole('status')
    expect(spinner).toBeInTheDocument()
    expect(screen.queryByText(/Loading/)).not.toBeInTheDocument()
  })

  it('has proper accessibility attributes', () => {
    render(<LoadingSpinner message="Test" />)
    const spinner = screen.getByRole('status')
    expect(spinner).toHaveClass('animate-spin')
    expect(spinner).toHaveClass('rounded-full')
  })
})
