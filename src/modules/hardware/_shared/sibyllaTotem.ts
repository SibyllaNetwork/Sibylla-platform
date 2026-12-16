/**
 * Sibylla Totem è un progetto separato (app + back end propri sul server OVH, dominio sibyllatech.com):
 * i totem fisici si collegano e si gestiscono lì. Platform lo apre soltanto con un link.
 */
export const SIBYLLA_TOTEM_URL = process.env.REACT_APP_SIBYLLA_TOTEM_URL || 'https://app.sibyllatech.com'
