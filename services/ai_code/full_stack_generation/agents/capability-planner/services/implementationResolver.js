import {
  getAllCapabilities
} from "./capabilityDiscovery.js";

export async function resolveImplementation({
  capability,
  provider,
  packageName
}) {
  const registry = await getAllCapabilities();

  const matchedCapability = registry.find(
    (item) =>
      item.id === capability ||
      item.name.toLowerCase() ===
        String(capability).toLowerCase()
  );

  if (!matchedCapability) {
    return {
      success: false,
      source: "discovery_required",
      message: "Capability not found in registry."
    };
  }

  const implementations =
    matchedCapability.implementations || [];

  const implementation = implementations.find(
    (item) => {
      if (provider && item.provider !== provider) {
        return false;
      }

      if (
        packageName &&
        item.package_name !== packageName &&
        !item.dependencies?.includes(packageName)
      ) {
        return false;
      }

      return true;
    }
  );

  if (!implementation) {
    return {
      success: false,
      source: "registry",
      message: "Matching implementation not found."
    };
  }

  return {
    success: true,
    source: "registry",
    capability: matchedCapability.id,
    implementation
  };
}