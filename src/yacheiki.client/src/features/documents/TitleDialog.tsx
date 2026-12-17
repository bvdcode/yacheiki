import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { documentsKey, path, write, type Workbook } from "./documentsApi";

export default function TitleDialog({
  editing,
  token,
  close,
}: {
  editing: Workbook | "new";
  token: string;
  close: () => void;
}) {
  const { t } = useTranslation();
  const query = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: async (title: string) => {
      if (editing === "new") {
        const result: { id: string } = await (
          await write(path, token, { title })
        ).json();
        return result.id;
      }
      await write(path + "/" + editing.id, token, { title }, "PUT");
    },
    onSuccess: (id) => {
      close();
      void query.invalidateQueries({ queryKey: documentsKey });
      if (id) {
        void navigate("/documents/" + id);
      }
    },
  });
  return (
    <Dialog open onClose={close} fullWidth maxWidth="xs">
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          const name = String(
            new FormData(e.currentTarget).get("title"),
          ).trim();
          if (name) {
            save.mutate(name);
          }
        }}
      >
        <DialogTitle>
          {t(editing === "new" ? "docs.new" : "docs.rename")}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              autoFocus
              label={t("docs.name")}
              name="title"
              defaultValue={
                editing === "new" ? t("docs.untitled") : editing.title
              }
              required
              onFocus={(e) => e.target.select()}
              slotProps={{
                htmlInput: { maxLength: 200, pattern: ".*\\S.*" },
              }}
            />
            {save.error && (
              <Alert severity="error">{apiErrorMessage(save.error, t)}</Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>{t("common.cancel")}</Button>
          <Button type="submit" variant="contained" loading={save.isPending}>
            {t(editing === "new" ? "common.create" : "common.save")}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
