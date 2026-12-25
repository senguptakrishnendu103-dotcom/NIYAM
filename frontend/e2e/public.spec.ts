import { test, expect } from '@playwright/test'

test.describe('public pages', () => {
  test('landing page shows the product context and human-review stance', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: /Bring compliance evidence into clear view/i })).toBeVisible()
    await expect(page.getByText(/does not determine legal compliance/i)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  test('theme switch applies dark mode and persists after reload', async ({ page }) => {
    await page.goto('/')
    const switchToDark = page.getByRole('checkbox', { name: 'Switch to dark theme' })
    await switchToDark.check()

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate(() => localStorage.getItem('niyam-theme'))).toBe('dark')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('checkbox', { name: 'Switch to light theme' })).toBeChecked()
  })

  test('login page renders the sign-in form and recovery link', async ({ page }) => {
    await page.goto('/login')

    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toBeVisible()
    await expect(page.getByPlaceholder('Enter password')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Forgot password?' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Create an account' })).toBeVisible()
  })
})
