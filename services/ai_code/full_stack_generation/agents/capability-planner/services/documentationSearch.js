let documentationProvider = null;

export function configureDocumentationProvider(provider) {
  documentationProvider = provider;
}

export async function searchDocumentation(query) {
  if (!documentationProvider) {
    return {
      success: false,
      results: [],
      message: "Documentation search provider is not configured."
    };
  }

  return documentationProvider(query);
}