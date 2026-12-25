// Shared by the offline scenario compiler and reader; no catalog or host services.
export { isLibraryLocale, LIBRARY_LOCALES, type LibraryLocale } from "./domain/locales";
export {
  checkLicence,
  creativeCommonsName,
  derivedFromSchema,
  isOutgoingLicence,
  isSourceLicence,
  licenceUrl,
  OUTGOING_LICENCES,
  storedDerivedFromSchema,
  type DerivedFrom,
  type OutgoingLicence,
  type SourceLicence,
} from "./domain/licence";
