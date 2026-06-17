import { contactService as contactServiceContacts } from './contact.service.contacts';
import { contactService as contactServiceCompanies } from './contact.service.companies';

export const contactService = {
  ...contactServiceContacts,
  ...contactServiceCompanies,
};
