import {
  Avatar,
  Collapse,
  IconButton,
  ListItemAvatar,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TransitionGroup } from "react-transition-group";
import type { Collaborator } from "./workbookPresence";

function avatar(member: Collaborator) {
  return (
    <Avatar
      src={member.pictureUrl ?? undefined}
      slotProps={{ img: { alt: "", referrerPolicy: "no-referrer" } }}
      aria-hidden="true"
      sx={{
        width: 28,
        height: 28,
        bgcolor: member.color,
        color: "common.white",
        border: 2,
        borderColor: member.color,
      }}
    >
      {Array.from(member.name)[0]?.toLocaleUpperCase()}
    </Avatar>
  );
}

export default function WorkbookParticipants({
  members,
}: {
  members: Collaborator[];
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("lg"));
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const limit = wide ? 3 : 1;
  const extra = members.slice(limit);
  const timeout = reduced ? 0 : theme.transitions.duration.shorter;
  return (
    <>
      <Stack
        direction="row"
        slot="actions"
        sx={{ "&:empty": { display: "none" } }}
      >
        <TransitionGroup component={null}>
          {members.slice(0, limit).map((member) => (
            <Collapse
              key={member.id}
              orientation="horizontal"
              timeout={timeout}
            >
              <Tooltip title={t("docs.jumpTo", { name: member.name })}>
                <IconButton size="small" onClick={member.jump}>
                  {avatar(member)}
                </IconButton>
              </Tooltip>
            </Collapse>
          ))}
          {extra.length > 0 && (
            <Collapse
              key="more"
              orientation="horizontal"
              timeout={timeout}
              onExited={() => setAnchor(null)}
            >
              <Tooltip title={t("docs.participants")}>
                <IconButton
                  size="small"
                  aria-haspopup="menu"
                  aria-expanded={!!anchor}
                  onClick={(event) => setAnchor(event.currentTarget)}
                >
                  <Avatar sx={{ width: 28, height: 28, fontSize: "0.8rem" }}>
                    +{extra.length}
                  </Avatar>
                </IconButton>
              </Tooltip>
            </Collapse>
          )}
        </TransitionGroup>
      </Stack>
      <Menu
        anchorEl={anchor}
        open={!!anchor && extra.length > 0}
        disableRestoreFocus
        onClose={() => {
          anchor?.focus();
          setAnchor(null);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {extra.map((member) => (
          <MenuItem
            key={member.id}
            onClick={() => {
              setAnchor(null);
              member.jump();
            }}
          >
            <ListItemAvatar>{avatar(member)}</ListItemAvatar>
            <ListItemText slotProps={{ primary: { noWrap: true } }}>
              {member.name}
            </ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
