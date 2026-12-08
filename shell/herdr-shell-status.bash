# Herdr: make a shell show up in the sidebar's Agents list while a command runs.
#
# Herdr lists any terminal whose program reports a status over OSC 7501
# (ESC ] 7501 ; state=<s>:app=<a> BEL). This reports state=working when a
# command starts and sets the terminal title to it, so the Agents list and the
# tab say what is running. At the prompt it sends state=clear and an empty title,
# and the shell leaves the list.
#
# There is no "done": Herdr's core (0.1.23) clears a tab shell's own status
# whenever the shell is back at its prompt, so a done report, even one sent a
# second later, is wiped within half a second. (A shell started some other way,
# e.g. `bash --rcfile x -i`, isn't treated as the tab's shell and keeps it.)
#
# Interactive programs (editors, pagers, ssh, REPLs, agents) are skipped: they'd
# otherwise sit at "working" the whole time you use them.
#
# Source after starship/mise in ~/.bashrc. Set HERDR_SHELL_IGNORE (extra command
# names to skip, space-separated) before sourcing it.

[[ $- == *i* && -n ${HC_TERMINAL_ID-} ]] || return 0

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
  [[ -n ${__herdr_t0-} ]] || return 0   # no command ran (empty line, ctrl-c)
  __herdr_t0=
  [[ -n $(__herdr_cmd) ]] || return 0   # a skipped program: nothing was reported
  printf '\e]7501;state=clear\a\e]2;\a'
}

# Mark that a command ran, in the shell itself (an arithmetic expansion that
# prints nothing, the trick starship uses), then emit the report from a subshell.
PS0='${__herdr_t0:$((__herdr_t0=EPOCHSECONDS,0)):0}$(__herdr_preexec)'"${PS0-}"
PROMPT_COMMAND="${PROMPT_COMMAND:+$PROMPT_COMMAND; }__herdr_precmd"
