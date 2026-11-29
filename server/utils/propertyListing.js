const MAX_FILTER_LENGTH = 100;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPropertyListFilter(query = {}, status = 'approved') {
  const filter = status ? { status } : {};
  for (const key of ['search', 'type', 'city']) {
    const value = query[key] ?? '';
    if (typeof value !== 'string' || value.length > MAX_FILTER_LENGTH) {
      throw new TypeError(`Invalid ${key} filter.`);
    }
    const normalized = value.trim();
    if (!normalized) continue;
    if (key === 'type') filter.type = normalized;
    else if (key === 'search') filter.title = { $regex: escapeRegex(normalized), $options: 'i' };
    else filter.city = { $regex: escapeRegex(normalized), $options: 'i' };
  }
  return filter;
}

module.exports = { buildPropertyListFilter, escapeRegex };
