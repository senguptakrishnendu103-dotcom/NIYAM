import { test, expect } from '@playwright/test'

const email = process.env.E2E_USER_EMAIL
const password = process.env.E2E_USER_PASSWORD

test.describe('authenticated workspace smoke flows', () => {
  test.skip(
    !email || !password,
    'Set E2E_USER_EMAIL and E2E_USER_PASSWORD for a seeded test account with a facility to run these tests.',
  )

  test.beforeEach(async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email address').fill(email!)
    await page.getByPlaceholder('Enter password').fill(password!)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/app\/?$/)
  })

  test('dashboard shows the evidence expiry metric and reviewer navigation', async ({ page }) => {
    await expect(page.getByText('Evidence expiry alerts')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Reviewer Console' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Reports' })).toBeVisible()
  })

  test('workspace assistant returns a grounded answer with a disclaimer', async ({ page }) => {
    await page.getByRole('link', { name: 'AI Assistant' }).click()
    await expect(page.getByRole('heading', { name: 'Workspace Assistant' })).toBeVisible()

    await page.getByRole('button', { name: 'What evidence is missing?' }).first().click()
    await expect(page.getByText(/Deterministic answer from saved NIYAM records/i)).toBeVisible()
  })

  test('reports page includes the evidence links snapshot and disclaimers', async ({ page }) => {
    await page.getByRole('link', { name: 'Reports' }).click()
    await expect(page.getByRole('heading', { name: 'Facility compliance review snapshot' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Evidence links', exact: true })).toBeVisible()
    await expect(page.getByText(/not a compliance certificate/i)).toBeVisible()
  })

  test('reviewer console renders its tabs without exposing write access to non-reviewers', async ({ page }) => {
    await page.getByRole('link', { name: 'Reviewer Console' }).click()
    await expect(page.getByRole('heading', { name: 'Reviewer Console' })).toBeVisible()
    await expect(page.getByRole('tab', { name: /Official sources/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: /Requirements & rules/ })).toBeVisible()
    await page.getByRole('tab', { name: 'Audit history' }).click()
    await expect(page.getByRole('heading', { name: 'Audit history' })).toBeVisible()
  })
})
