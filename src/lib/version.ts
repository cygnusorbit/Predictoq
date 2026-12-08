import pkg from "../../package.json";

/** Version shown under the logo. Comes from package.json, which update_version.py keeps current. */
export const APP_VERSION: string = pkg.version;
