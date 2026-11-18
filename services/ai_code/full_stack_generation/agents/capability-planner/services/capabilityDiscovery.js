import {
  loadCapabilityRegistry,
  searchRegistryCapabilities,
  getRegistryCapability
} from "../registry/capabilityRegistry.js";

export async function discoverCapabilities(query) {
  const capabilities =
    await searchRegistryCapabilities(query);

  return capabilities.map((capability) => ({
    id: capability.id,
    name: capability.name,
    description: capability.description,
    category: capability.category,
    status: capability.status,
    implementations: capability.implementations || []
  }));
}

export async function getCapabilityDetails(id) {
  return getRegistryCapability(id);
}

export async function getAllCapabilities() {
  return loadCapabilityRegistry();
}