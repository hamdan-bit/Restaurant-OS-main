import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import WorkspaceTheme from '../theme/WorkspaceTheme'
import GlassSurface from '../components/GlassSurface'
import AppearancePicker from '../components/AppearancePicker'

// Standalone visual fixture. No router or data service dependencies.
export default function ThemePreview() {
  return (
    <WorkspaceTheme>
      {(appearance) => (
        <Box
          sx={{
            minHeight: '100dvh',
            background: 'radial-gradient(ellipse at 78% 0%, #d5845044, transparent 55%)',
          }}
        >
          <GlassSurface variant="header">
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ px: 3, py: 2 }}
            >
              <Typography fontWeight={700}>FairPrice / Workspace</Typography>
              <AppearancePicker {...appearance} />
            </Stack>
          </GlassSurface>
          <Stack spacing={3} sx={{ maxWidth: 640, mx: 'auto', p: { xs: 2, sm: 5 } }}>
            <Typography variant="h1">Restaurant appearance</Typography>
            <GlassSurface variant="floating">
              <Box sx={{ p: 3 }}>
                <Typography variant="h2">Lakeside Café</Typography>
                <Typography color="text.secondary">
                  Sample workspace · {appearance.mode} mode
                </Typography>
              </Box>
            </GlassSurface>
            <Card>
              <Stack spacing={3} sx={{ p: 3 }}>
                <Typography variant="h2">Menu item</Typography>
                <TextField label="Item name" defaultValue="Spiced milk tea" />
                <TextField label="Price (UGX)" defaultValue="4,500" />
                <Stack direction="row" spacing={1}>
                  <Button variant="contained">Save item</Button>
                  <Button variant="outlined">Cancel</Button>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Component preview only. Changes are not saved.
                </Typography>
              </Stack>
            </Card>
          </Stack>
        </Box>
      )}
    </WorkspaceTheme>
  )
}
