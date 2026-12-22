/** PUTs a file to a presigned upload URL with the headers the API signed. True when storage took it. */
export async function putBookingFile(
    uploadUrl: string,
    file: File,
    headers: Array<{ name: string, value: string }>
): Promise<boolean> {
    const requestHeaders = new Headers()
    for (const header of headers) {
        requestHeaders.set(header.name, header.value)
    }
    const response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: requestHeaders,
        body: file
    })
    return response.ok
}
