let packageSearchProvider = null;

export function configurePackageSearchProvider(provider) {
  packageSearchProvider = provider;
}

export async function searchPackages(query) {
  if (!packageSearchProvider) {
    return {
      success: false,
      results: [],
      message: "Package search provider is not configured."
    };
  }

  return packageSearchProvider(query);
}

export async function inspectPackageCompatibility({
  name,
  version,
  platformContext
}) {
  if (!packageSearchProvider) {
    return {
      success: false,
      message: "Package inspection provider is not configured."
    };
  }

  return packageSearchProvider({
    action: "inspect",
    name,
    version,
    platformContext
  });
}