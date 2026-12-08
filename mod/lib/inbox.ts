import { diagramFileName, type DiagramFile } from './diagram.ts'

export type InboxFs = {
  write(path: string, text: string): Promise<unknown>
  rename(from: string, to: string): Promise<unknown>
}

// shortcut: 경로를 `\` 로만 잇는다(Windows 전용), 다른 OS 를 지원할 때 경로 결합을 바꾼다.
export const inboxDir = (userProfile: string): string => `${userProfile}\\.orca-concept-board\\inbox`

// 임시 파일에 쓴 뒤 바꿔서 읽는 쪽이 반쯤 쓴 파일을 보지 못하게 한다.
export async function writeDiagram(fs: InboxFs, dir: string, file: DiagramFile): Promise<string> {
  const name = diagramFileName(file)
  const tmp = `${dir}\\.${name}.tmp`
  const finalPath = `${dir}\\${name}`
  await fs.write(tmp, JSON.stringify(file, null, 2))
  await fs.rename(tmp, finalPath)
  return finalPath
}
