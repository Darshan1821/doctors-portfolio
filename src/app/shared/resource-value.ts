import { Resource } from '@angular/core';

/**
 * A resource's value, or `undefined` while loading or after an error.
 * (`resource.value()` throws once the loader has failed, which would break any
 * `computed` reading it, e.g. when one of several reads is refused.)
 */
export function valueOf<T>(r: Resource<T>): T | undefined {
  return r.hasValue() ? r.value() : undefined;
}
