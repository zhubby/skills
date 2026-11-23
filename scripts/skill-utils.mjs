/**
 * [INPUT]: 接收命令参数或 frontmatter 中的技能名称。
 * [OUTPUT]: 导出 isSkillName，判断名称是否符合本库的目录规则。
 * [POS]: scripts/ 的纯规则模块；新建与校验命令共享此边界。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

export function isSkillName(name) {
  return typeof name === 'string'
    && name.length >= 1
    && name.length <= 64
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(name);
}
