import { api } from '@data-mcp/backend/api'
import { useMutation, useQuery } from 'convex/react'

export function useCurrentOrg() {
  const currentUser = useQuery(api.users.current)
  const orgs = useQuery(api.organizations.listForCurrentUser)
  const createOrg = useMutation(api.organizations.createLocalOrg)
  const currentOrg = orgs?.find((entry) => entry.organization)?.organization ?? null

  return {
    currentUser,
    orgs,
    currentOrg,
    createOrg,
    isLoading: currentUser === undefined || orgs === undefined,
  }
}
