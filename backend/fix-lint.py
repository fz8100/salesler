#!/usr/bin/env python3
"""
Fix ESLint rules across the backend:
  1. @typescript-eslint/use-unknown-in-catch-callback-variable
     Add `: unknown` to `.catch((err)` parameters

  2. @typescript-eslint/no-confusing-void-expression
     Wrap expression-body arrow functions in `.catch()` with block bodies
"""
import re
import os

SRC_DIR = r'C:\Saas\Salesler\salesler\backend\src'


def get_all_ts_files():
    matches = []
    for root, dirs, files in os.walk(SRC_DIR):
        for f in files:
            if f.endswith('.ts'):
                matches.append(os.path.join(root, f))
    return sorted(matches)


def find_matching_paren(text, start):
    """Find matching closing paren for opening paren at `start`. Returns -1 if not found."""
    if start >= len(text) or text[start] != '(':
        return -1
    depth = 1
    for i in range(start + 1, len(text)):
        if text[i] == '(':
            depth += 1
        elif text[i] == ')':
            depth -= 1
            if depth == 0:
                return i
    return -1


def process_file(filepath):
    """Process a single file."""
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    original = content

    # ---- Step 1: Add :unknown type annotation to err in .catch((err) ---
    content = re.sub(r'\.catch\(\(err\)(?=\s*=>)', '.catch((err: unknown)', content)

    if '.catch((err: unknown)' not in content:
        return False

    # ---- Step 2: Fix expression bodies ---
    # We'll scan the content left-to-right and fix .catch((err: unknown) => <expr>)
    # where <expr> is not a block (doesn't start with {)

    result = []
    i = 0
    changed = False

    while i < len(content):
        # Look for .catch((err: unknown)
        catch_start = content.find('.catch((err: unknown)', i)
        if catch_start < 0:
            result.append(content[i:])
            break

        # Copy everything before this .catch
        result.append(content[i:catch_start])

        # Find the opening paren of .catch(
        catch_paren = catch_start + len('.catch')  # position of (
        # Verify it's actually (
        if content[catch_paren] != '(':
            result.append(content[catch_start:catch_start + 1])
            i = catch_start + 1
            continue

        # Find matching closing paren
        close_paren = find_matching_paren(content, catch_paren)
        if close_paren < 0:
            result.append(content[catch_start:])
            break

        # Extract the full .catch(...) call
        catch_call = content[catch_start:close_paren + 1]

        # Now analyze the arrow function
        # The pattern is: .catch((err: unknown) => <body>)
        # We need to check if <body> is a block (starts with {) or expression

        arrow_match = re.match(
            r'\.catch\(\(err: unknown\)\s*=>\s*(\S)',
            catch_call
        )

        if not arrow_match:
            # Unexpected format, copy as-is
            result.append(catch_call)
            i = close_paren + 1
            continue

        first_char = arrow_match.group(1)

        if first_char == '{':
            # Already a block body - no change needed
            # But we might have already added :unknown type annotation
            result.append(catch_call)
            i = close_paren + 1
            continue

        # ---- Expression body - needs wrapping in braces ----
        # Find the body start (after =>)
        arrow_idx = catch_call.index('=>')
        body_start = arrow_idx + 2

        # The body is everything after => until the closing ) of .catch(
        # The close_paren is relative to content, body is relative to catch_call
        body = catch_call[body_start:-1].strip()  # -1 excludes the closing ) of .catch(

        # Remove trailing comma in expression body
        if body.endswith(','):
            body = body[:-1]

        # Extract indentation from the catch_call
        # Find the line where .catch starts
        line_start = content.rfind('\n', 0, catch_start)
        if line_start < 0:
            line_start = 0
        else:
            line_start += 1  # skip the newline

        line_prefix = content[line_start:catch_start]

        # Build the fixed version: .catch((err: unknown) => { body; })
        fixed_body = '{ ' + body + '; }'
        fixed_call = catch_call[:body_start] + ' ' + fixed_body + catch_call[-1:]

        result.append(fixed_call)
        changed = True
        i = close_paren + 1

    if changed:
        content = ''.join(result)
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        return True

    return False


def fix_tsconfig():
    """Add scripts/**/*.ts to tsconfig include."""
    tsconfig_path = r'C:\Saas\Salesler\salesler\backend\tsconfig.json'
    with open(tsconfig_path, 'r', encoding='utf-8') as f:
        content = f.read()

    if '"scripts/**/*.ts"' in content:
        print("tsconfig.json: 'scripts/**/*.ts' already in include")
        return

    content = content.replace(
        '"include": ["src/**/*.ts"]',
        '"include": ["src/**/*.ts", "scripts/**/*.ts"]'
    )

    with open(tsconfig_path, 'w', encoding='utf-8') as f:
        f.write(content)
    print("tsconfig.json: added 'scripts/**/*.ts' to include")


def main():
    files = get_all_ts_files()
    changed = 0
    for fp in files:
        if process_file(fp):
            print(f"Fixed: {os.path.relpath(fp, r'C:\\Saas\\Salesler\\salesler\\backend')}")
            changed += 1

    print(f"\nTotal files changed: {changed}")
    fix_tsconfig()


if __name__ == '__main__':
    main()
