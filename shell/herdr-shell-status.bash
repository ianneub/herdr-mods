# Herdr: make a shell show up in the sidebar's Agents list while a command runs.
#
# Herdr lists any terminal whose program reports a status over OSC 7501
# (ESC ] 7501 ; state=<s>:app=<a> BEL). This reports:
#   command starts            -> state=working  (spinner in the Agents list / space)
#   it ends after >= N sec    -> state=done     (Herdr's "finished" mark + toast if you weren't looking)
#   it ends sooner            -> state=clear    (the shell drops out of the Agents list again)
# and sets the terminal title to the command while it runs (kept after a "done"),
# so the Agents list and tab say what it is.
#
# Interactive programs (editors, pagers, ssh, REPLs, agents) are skipped: they'd
# otherwise sit at "working" the whole time you use them.
#
# Source after starship/mise in ~/.bashrc. Tunables (set before sourcing):
#   HERDR_SHELL_DONE_AFTER   seconds before a finished command reports "done" (default 10)
#   HERDR_SHELL_IGNORE       extra command names to skip, space-separated

[[ $- == *i* && -n ${HC_TERMINAL_ID-} ]] || return 0

: "${HERDR_SHELL_DONE_AFTER:=10}"
__herdr_ignore=" claude codex pi opencode cursor-agent hc herdr herdr-app
  vi vim nvim nano emacs micro hx code less more most man bat tig lazygit
  ssh mosh et autossh tmux screen zellij top htop btop watch
  bash zsh sh fish python python3 ipython node irb pry psql mysql sqlite3 redis-cli
  ${HERDR_SHELL_IGNORE-} "
__herdr_ignore=" ${__herdr_ignore//[$'\n\t ']/ } "

# Prints the command line just entered, if it should be tracked; nothing otherwise.
__herdr_cmd() {
  local line word
  # `history 1`, not `fc -l -1`: fc skips the newest entry, taking it for itself.
  line=$(HISTTIMEFORMAT= history 1) || return
  line=${line#"${line%%[![:space:]]*}"}   # "  123  cmd" -> "123  cmd"
  line=${line#*[[:space:]]}
  line=${line#"${line%%[![:space:]]*}"}
  [[ -n $line ]] || return
  for word in $line; do
    case $word in
      *=*|sudo|time|nohup|exec|command|env|noglob) continue ;;
    esac
    word=${word##*/}
    [[ $__herdr_ignore == *" $word "* ]] && return
    break
  done
  printf '%s' "${line//[$'\e\a\n']/ }"
}

# PS0: runs in a subshell just before the command; its output goes to the terminal.
__herdr_preexec() {
  local cmd
  cmd=$(__herdr_cmd) || return
  [[ -n $cmd ]] || return
  printf '\e]2;%s\a\e]7501;state=working:app=shell\a' "${cmd:0:80}"
}

__herdr_precmd() {
  local cmd t0=${__herdr_t0-}
  __herdr_t0=
  [[ -n $t0 ]] || return 0
  cmd=$(__herdr_cmd)
  [[ -n $cmd ]] || return 0
  if (( EPOCHSECONDS - t0 >= HERDR_SHELL_DONE_AFTER )); then
    printf '\e]7501;state=done:app=shell\a'   # keep the title: the list shows what finished
  else
    printf '\e]7501;state=clear\a\e]2;\a'
  fi
}

# Record the start time in the shell itself (an arithmetic expansion that prints
# nothing, the trick starship uses), then emit the report from a subshell.
PS0='${__herdr_t0:$((__herdr_t0=EPOCHSECONDS,0)):0}$(__herdr_preexec)'"${PS0-}"
PROMPT_COMMAND="${PROMPT_COMMAND:+$PROMPT_COMMAND; }__herdr_precmd"
