import { expect, test } from 'vitest'
import { placeInJpeg, roughPlace } from '../src/lib/place'

/** An 8 by 8 black picture tagged 25 44 30 S, 28 11 12 E (Pretoria). */
const TINY = '/9j/4AAQSkZJRgABAQAAAQABAAD/4QCIRXhpZgAATU0AKgAAAAgAAYglAAQAAAABAAAAGgAAAAAABAABAAIAAAACUwAAAAACAAUAAAADAAAAUAADAAIAAAACRQAAAAAEAAUAAAADAAAAaAAAAAAAAAAZAAAAAQAAACwAAAABAAAAHgAAAAEAAAAcAAAAAQAAAAsAAAABAAAADAAAAAH/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q=='
const bytes = () => Uint8Array.from(atob(TINY), (c) => c.charCodeAt(0))

test('reads the position a phone wrote into the photo, rounded to about 1 km', () => {
  expect(placeInJpeg(bytes().buffer)).toEqual({ lat: -25.74, lon: 28.19, from: 'photo' })
})
test('a photo cut short at any point never throws', () => {
  const b = bytes()
  for (let n = 0; n < b.length; n++) expect(() => placeInJpeg(b.slice(0, n).buffer)).not.toThrow()
})
test('places that cannot be real are dropped', () => {
  for (const [lat, lon] of [[0, 0], [NaN, 3], [91, 0], [0, 181]]) expect(roughPlace(lat, lon, 'phone')).toBeUndefined()
})
