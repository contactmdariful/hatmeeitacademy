/** Bound homepage reads without changing full catalog and resource pages. */
export const HOME_LIMITS = { courses: 6, categories: 12, posts: 3, faqs: 6, testimonials: 24 } as const;

export function selectHomeCourses<T extends { id: string }>(pinned: T[], latest: T[]): T[] {
  const seen = new Set<string>();
  return [...pinned, ...latest].filter((course) => {
    if (seen.has(course.id)) return false;
    seen.add(course.id);
    return true;
  }).slice(0, HOME_LIMITS.courses);
}