export interface RepositoryAddressInterface {
    readonly host: string;
    readonly owner: string;
    readonly name: string;
}

const OWNER_AND_NAME = String.raw`(?<owner>[^/]+)/(?<name>[^/]+?)(?:\.git)?/?$`;
const URL_ADDRESS = new RegExp(
    String.raw`^(?:https|ssh)://(?:[^@/]+@)?(?<host>[^/:]+)(?::\d+)?/${OWNER_AND_NAME}`
);
const SCP_ADDRESS = new RegExp(String.raw`^(?:[^@/]+@)?(?<host>[^/:]+):${OWNER_AND_NAME}`);

/** Finds the repository a remote of Git points to, in any of the forms Git accepts for GitHub. */
export function findRepositoryAddress(remoteUrl: string): RepositoryAddressInterface | undefined {
    const match = URL_ADDRESS.exec(remoteUrl) ?? SCP_ADDRESS.exec(remoteUrl);
    if (match?.groups === undefined) return undefined;

    const { host, owner, name } = match.groups as unknown as RepositoryAddressInterface;

    return { host: host.toLowerCase(), owner, name };
}
