function createApiError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') || '';
  if (!/^application\/(?:[\w.+-]+\+)?json\b/i.test(contentType)) {
    throw createApiError(
      `La API devolvió una respuesta no válida (HTTP ${response.status}). Verifica que la ruta /api y la versión actual de la API estén desplegadas.`,
      response.status,
    );
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw createApiError(`La API devolvió JSON no válido (HTTP ${response.status}).`, response.status);
  }

  if (!response.ok) {
    throw createApiError(result.error || `La solicitud falló (${response.status}).`, response.status);
  }
  return result;
}
