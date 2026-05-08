import type { IntegrationId } from '@data-mcp/shared'
import { create } from 'zustand'

type SetupStep = 1 | 2 | 3

type SetupWizardState = {
  step: SetupStep
  selectedIntegrations: IntegrationId[]
  hydratedOrgId: string | null
  issuedToken: string | null
  isSecretModalOpen: boolean
  isSecretRevealed: boolean
  isSavingIntegrations: boolean
  isIssuingToken: boolean
  setStep: (step: SetupStep) => void
  setSelectedIntegrations: (selectedIntegrations: IntegrationId[]) => void
  setHydratedOrgId: (hydratedOrgId: string | null) => void
  toggleIntegration: (integration: IntegrationId) => void
  setIssuedToken: (issuedToken: string | null) => void
  setIsSecretModalOpen: (isSecretModalOpen: boolean) => void
  setIsSecretRevealed: (isSecretRevealed: boolean) => void
  setIsSavingIntegrations: (isSavingIntegrations: boolean) => void
  setIsIssuingToken: (isIssuingToken: boolean) => void
}

export const useSetupWizard = create<SetupWizardState>((set) => ({
  step: 1,
  selectedIntegrations: ['postgres', 'sentry'],
  hydratedOrgId: null,
  issuedToken: null,
  isSecretModalOpen: false,
  isSecretRevealed: false,
  isSavingIntegrations: false,
  isIssuingToken: false,
  setStep: (step) => set({ step }),
  setSelectedIntegrations: (selectedIntegrations) => set({ selectedIntegrations }),
  setHydratedOrgId: (hydratedOrgId) => set({ hydratedOrgId }),
  toggleIntegration: (integration) =>
    set((state) => ({
      selectedIntegrations: state.selectedIntegrations.includes(integration)
        ? state.selectedIntegrations.filter((item) => item !== integration)
        : [...state.selectedIntegrations, integration],
    })),
  setIssuedToken: (issuedToken) => set({ issuedToken }),
  setIsSecretModalOpen: (isSecretModalOpen) => set({ isSecretModalOpen }),
  setIsSecretRevealed: (isSecretRevealed) => set({ isSecretRevealed }),
  setIsSavingIntegrations: (isSavingIntegrations) => set({ isSavingIntegrations }),
  setIsIssuingToken: (isIssuingToken) => set({ isIssuingToken }),
}))
