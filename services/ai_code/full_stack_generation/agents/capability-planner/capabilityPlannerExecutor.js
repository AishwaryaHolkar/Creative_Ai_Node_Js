import {
  discoverCapabilities,
  getCapabilityDetails
} from "./services/capabilityDiscovery.js";

import {
  searchDocumentation
} from "./services/documentationSearch.js";

import {
  searchPackages,
  inspectPackageCompatibility
} from "./services/packageDiscovery.js";

import {
  resolveImplementation
} from "./services/implementationResolver.js";

export async function executeCapabilityTool(
  name,
  args,
  context = {}
) {
  switch (name) {
    case "search_capabilities":
      return discoverCapabilities(args.query);

    case "get_capability_details":
      return getCapabilityDetails(args.capability_id);

    case "search_documentation":
      return searchDocumentation(args.query);

    case "search_packages":
      return searchPackages(args.query);

    case "inspect_package_compatibility":
      return inspectPackageCompatibility({
        name: args.name,
        version: args.version,
        platformContext: context.platformContext
      });

    case "resolve_implementation":
      return resolveImplementation({
        capability: args.capability,
        provider: args.provider,
        packageName: args.package_name
      });

    default:
      throw new Error(
        `Unknown capability tool: ${name}`
      );
  }
}