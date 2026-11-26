import { Container, Paper, Stack, Typography } from '@mui/material'

function App() {
  return (
    <Container maxWidth="sm">
      <Stack sx={{ minHeight: '100vh', justifyContent: 'center' }}>
        <Paper component="main" elevation={2} sx={{ p: 5 }}>
          <Typography component="h1" variant="h3" gutterBottom>
            ComplyHR is ready
          </Typography>
          <Typography color="text.secondary">
            The Rails and React development environment has been initialized.
          </Typography>
        </Paper>
      </Stack>
    </Container>
  )
}

export default App
